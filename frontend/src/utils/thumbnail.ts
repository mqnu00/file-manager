/**
 * 网格缩略图客户端：模块级缓存（object URL）+ 并发请求合并 + 失败记忆。
 * 缓存键带修改时间/大小，源文件或文件夹变化后自动重新生成。
 */
import { getThumbnail } from '@/api/file'
import type { FileItem } from '@/types'

/** 请求的缩略图最长边尺寸（像素；服务端按原比例完整缩放、不裁切，前端 contain 展示） */
export const THUMBNAIL_SIZE = 256

/** 与后端 thumbnailService 保持一致的图片扩展名集合 */
const IMAGE_EXTENSIONS = new Set([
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

export function isImageFileName(name: string): boolean {
  const idx = name.lastIndexOf('.')
  if (idx <= 0) return false
  return IMAGE_EXTENSIONS.has(name.slice(idx + 1).toLowerCase())
}

/** 缩略图候选：图片文件，或文件夹（后端取名称排序后的第一张图片做封面）；失效链接跳过 */
export function isThumbnailCandidate(file: FileItem): boolean {
  if (file.broken) return false
  return file.isDirectory || isImageFileName(file.name)
}

/** 缓存条数上限（约 400 × 20KB ≈ 8MB 内存） */
const MAX_CACHE_ENTRIES = 400
const cache = new Map<string, string>()
const misses = new Set<string>()
const inflight = new Map<string, Promise<string | null>>()

function cacheKey(file: FileItem): string {
  return `${file.path}|${file.modified}|${file.size}|${THUMBNAIL_SIZE}`
}

export function getCachedThumbnailUrl(file: FileItem): string | null {
  return cache.get(cacheKey(file)) ?? null
}

function remember(key: string, url: string): void {
  cache.set(key, url)
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) {
      const oldestUrl = cache.get(oldestKey)
      cache.delete(oldestKey)
      if (oldestUrl) revokeUrl(oldestUrl)
    }
  }
}

function revokeUrl(url: string): void {
  try {
    if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  } catch {
    // 忽略：非浏览器环境（测试）可能未实现
  }
}

/** 加载缩略图 URL；失败或非候选返回 null（并记住失败，避免反复请求） */
export function loadThumbnailUrl(file: FileItem): Promise<string | null> {
  if (!isThumbnailCandidate(file)) return Promise.resolve(null)
  const key = cacheKey(file)
  const cached = cache.get(key)
  if (cached) return Promise.resolve(cached)
  if (misses.has(key)) return Promise.resolve(null)
  const pending = inflight.get(key)
  if (pending) return pending

  const promise = getThumbnail(file.path, THUMBNAIL_SIZE)
    .then((blob) => {
      // 204（无缩略图）时 axios 可能给出空 Blob；按未命中处理
      if (!blob || blob.size === 0) {
        misses.add(key)
        return null
      }
      if (typeof URL.createObjectURL !== 'function') return null
      const url = URL.createObjectURL(blob)
      remember(key, url)
      return url
    })
    .catch(() => {
      misses.add(key)
      return null
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, promise)
  return promise
}

/** 清空缩略图缓存（测试用；同时释放 object URL） */
export function clearThumbnailCache(): void {
  for (const url of cache.values()) revokeUrl(url)
  cache.clear()
  misses.clear()
  inflight.clear()
}
