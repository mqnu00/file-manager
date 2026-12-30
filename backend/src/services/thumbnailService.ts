/**
 * 缩略图服务：按需生成图片缩略图（webp），带磁盘缓存与并发限制。
 *
 * 目标可以是图片文件，也可以是文件夹——文件夹取「按名称自然排序的第一张图片」做封面。
 * 缩略图按原图比例完整缩放为最长边不超过请求尺寸的图（不裁切），前端以 contain 展示。
 * sharp 为可选运行时能力：加载失败时返回 null（前端回退到文件/文件夹图标），不影响主流程。
 */

import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { log } from '../utils/logger'

/** 允许生成缩略图的图片扩展名（小写，不含点） */
export const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'avif',
  'tif',
  'tiff',
  'svg',
  'ico',
  'heic',
  'heif',
])

export const THUMB_MIN_SIZE = 64
export const THUMB_MAX_SIZE = 512
export const THUMB_DEFAULT_SIZE = 256

/** 缩略图缓存目录：可用环境变量覆盖（测试隔离 / Electron 自定义数据目录） */
function getCacheDir(): string {
  return (
    process.env.FILE_MANAGER_THUMBNAIL_DIR || path.join(os.homedir(), '.file-manager', 'thumbnails')
  )
}

/** 缓存条目保留时长（30 天） */
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000
/** 缓存条目数量上限（超出后按访问时间清理，留下 80%） */
const CACHE_MAX_FILES = 5000
/** 同时进行的 sharp 转码数（大目录首屏避免瞬时内存峰值） */
const MAX_CONCURRENCY = 4

export interface ThumbnailResult {
  data: Buffer
  contentType: string
}

/** 取扩展名（小写，不含点；无扩展名返回 ''） */
export function extOf(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx <= 0 ? '' : name.slice(idx + 1).toLowerCase()
}

export function isImageName(name: string): boolean {
  return IMAGE_EXTENSIONS.has(extOf(name))
}

/** 归一化 size 参数：非法值回退默认，夹在 [64, 512] */
export function normalizeThumbnailSize(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return THUMB_DEFAULT_SIZE
  return Math.min(THUMB_MAX_SIZE, Math.max(THUMB_MIN_SIZE, Math.round(n)))
}

/**
 * 文件夹封面：按名称自然排序取第一张图片（跳过隐藏文件与子目录）；没有则返回 null。
 * 自然排序（numeric）让 img2.jpg 排在 img10.jpg 前，与人的直觉一致。
 */
export function findFolderCover(dirPath: string): string | null {
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true })
  } catch {
    return null
  }
  const candidates: { name: string; fullPath: string }[] = []
  for (const entry of entries) {
    // 隐藏文件（含 macOS 的 ._xxx.jpg 元数据文件）与临时文件不参与封面选取
    if (entry.name.startsWith('.')) continue
    if (!isImageName(entry.name)) continue
    let isFile = entry.isFile()
    if (!isFile && entry.isSymbolicLink()) {
      try {
        isFile = fs.statSync(path.join(dirPath, entry.name)).isFile()
      } catch {
        isFile = false
      }
    }
    if (!isFile) continue
    candidates.push({ name: entry.name, fullPath: path.join(dirPath, entry.name) })
  }
  if (candidates.length === 0) return null
  candidates.sort((a, b) => {
    const cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    return cmp !== 0 ? cmp : a.name < b.name ? -1 : 1
  })
  return candidates[0].fullPath
}

/** 目标（文件/文件夹）对应的实际图片源路径 */
function resolveSourcePath(targetPath: string): string | null {
  let stat: fs.Stats
  try {
    stat = fs.statSync(targetPath)
  } catch {
    return null
  }
  if (stat.isDirectory()) return findFolderCover(targetPath)
  if (!stat.isFile()) return null
  return isImageName(targetPath) ? targetPath : null
}

/** 固定并发的信号量（先到先得） */
class Semaphore {
  private active = 0
  private queue: (() => void)[] = []
  constructor(private readonly max: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire()
    try {
      return await fn()
    } finally {
      this.release()
    }
  }

  private acquire(): Promise<void> {
    if (this.active < this.max) {
      this.active++
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => this.queue.push(resolve))
  }

  private release(): void {
    const next = this.queue.shift()
    if (next) next()
    else this.active--
  }
}

const semaphore = new Semaphore(MAX_CONCURRENCY)

type SharpConstructor = typeof import('sharp').default

let sharpPromise: Promise<SharpConstructor | null> | null = null

/** 惰性加载 sharp：未安装/平台不兼容时降级为不可用，不阻塞服务启动 */
function loadSharp(): Promise<SharpConstructor | null> {
  if (!sharpPromise) {
    sharpPromise = import('sharp')
      .then((mod) => (mod.default ?? mod) as unknown as SharpConstructor)
      .catch((e) => {
        log(
          'WARNING',
          'thumbnail',
          `sharp 不可用，缩略图将回退为图标: ${e instanceof Error ? e.message : e}`
        )
        return null
      })
  }
  return sharpPromise
}

/**
 * 缩略图渲染模式版本：写入缓存键，渲染方式变更（如 cover→contain）后
 * 旧缓存自然失效，不会把裁剪过的旧图当新图返回。
 */
const THUMB_RENDER_VERSION = 'contain-v1'

function cacheKeyOf(sourcePath: string, stat: fs.Stats, size: number): string {
  return crypto
    .createHash('sha1')
    .update(`${sourcePath}|${stat.mtimeMs}|${stat.size}|${size}|${THUMB_RENDER_VERSION}`)
    .digest('hex')
}

interface PendingJob {
  promise: Promise<ThumbnailResult | null>
}

/** 同一缓存键的并发请求合并 */
const pending = new Map<string, PendingJob>()

let pruneStarted = false

/** 启动后后台清理一次过期/超量缓存（尽力而为，失败不影响功能） */
function schedulePrune(): void {
  if (pruneStarted) return
  pruneStarted = true
  void (async () => {
    try {
      const dir = getCacheDir()
      const names = await fs.promises.readdir(dir).catch(() => [] as string[])
      if (names.length === 0) return
      const now = Date.now()
      const kept: { name: string; mtimeMs: number }[] = []
      for (const name of names) {
        const full = path.join(dir, name)
        try {
          const st = await fs.promises.stat(full)
          if (now - st.mtimeMs > CACHE_TTL_MS) {
            await fs.promises.unlink(full).catch(() => {})
          } else {
            kept.push({ name, mtimeMs: st.mtimeMs })
          }
        } catch {
          // 并发删除/瞬态错误，忽略
        }
      }
      if (kept.length > CACHE_MAX_FILES) {
        kept.sort((a, b) => a.mtimeMs - b.mtimeMs)
        const removeCount = kept.length - Math.floor(CACHE_MAX_FILES * 0.8)
        for (const item of kept.slice(0, removeCount)) {
          await fs.promises.unlink(path.join(dir, item.name)).catch(() => {})
        }
      }
    } catch {
      // 清理失败不影响缩略图生成
    }
  })()
}

async function generateThumbnail(
  sourcePath: string,
  size: number,
  cachePath: string
): Promise<ThumbnailResult | null> {
  const sharp = await loadSharp()
  if (!sharp) return null
  try {
    const data = await semaphore.run(() =>
      sharp(sourcePath, { failOn: 'none', animated: false })
        .rotate()
        // 等比完整缩放：最长边不超过 size，保持原图宽高比、不裁切（前端用 contain 展示）
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78 })
        .toBuffer()
    )
    // 落盘缓存：先写临时文件再 rename，避免并发读到半截文件
    try {
      fs.mkdirSync(path.dirname(cachePath), { recursive: true })
      const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`
      fs.writeFileSync(tmpPath, data)
      fs.renameSync(tmpPath, cachePath)
    } catch (e) {
      log('WARNING', 'thumbnail', `写缓存失败: ${e instanceof Error ? e.message : e}`)
    }
    return { data, contentType: 'image/webp' }
  } catch (e) {
    log(
      'WARNING',
      'thumbnail',
      `生成缩略图失败 ${sourcePath}: ${e instanceof Error ? e.message : e}`
    )
    return null
  }
}

/**
 * 获取缩略图（命中缓存直接读盘；否则用 sharp 生成并写缓存）。
 * 目标不是图片 / 文件夹内没有图片 / 生成失败 → null。
 */
export async function getThumbnail(
  targetPath: string,
  size: number
): Promise<ThumbnailResult | null> {
  const sourcePath = resolveSourcePath(targetPath)
  if (!sourcePath) return null
  let stat: fs.Stats
  try {
    stat = fs.statSync(sourcePath)
  } catch {
    return null
  }
  if (!stat.isFile()) return null

  schedulePrune()

  const cachePath = path.join(getCacheDir(), `${cacheKeyOf(sourcePath, stat, size)}.webp`)
  try {
    if (fs.statSync(cachePath).size > 0) {
      return { data: fs.readFileSync(cachePath), contentType: 'image/webp' }
    }
  } catch {
    // 未命中缓存，继续生成
  }

  const existing = pending.get(cachePath)
  if (existing) return existing.promise

  const promise = generateThumbnail(sourcePath, size, cachePath).finally(() => {
    pending.delete(cachePath)
  })
  pending.set(cachePath, { promise })
  return promise
}
