import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import sharp from 'sharp'
import {
  IMAGE_EXTENSIONS,
  extOf,
  findFolderCover,
  getThumbnail,
  isImageName,
  normalizeThumbnailSize,
  THUMB_DEFAULT_SIZE,
  THUMB_MAX_SIZE,
  THUMB_MIN_SIZE,
} from './thumbnailService'

let root: string

async function makeImage(filePath: string, width: number, height: number) {
  await sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 30, b: 30 } },
  })
    .png()
    .toFile(filePath)
}

beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-thumb-test-'))
})

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('缩略图服务：工具函数', () => {
  it('extOf / isImageName 识别常见图片扩展名（大小写不敏感）', () => {
    expect(extOf('Photo.JPG')).toBe('jpg')
    expect(extOf('noext')).toBe('')
    expect(extOf('.hidden')).toBe('')
    for (const ext of ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'tif', 'tiff', 'svg']) {
      expect(IMAGE_EXTENSIONS.has(ext)).toBe(true)
      expect(isImageName(`a.${ext.toUpperCase()}`)).toBe(true)
    }
    expect(isImageName('a.txt')).toBe(false)
    expect(isImageName('folder')).toBe(false)
  })

  it('normalizeThumbnailSize 非法值回退默认，越界夹取', () => {
    expect(normalizeThumbnailSize(undefined)).toBe(THUMB_DEFAULT_SIZE)
    expect(normalizeThumbnailSize('abc')).toBe(THUMB_DEFAULT_SIZE)
    expect(normalizeThumbnailSize('128')).toBe(128)
    expect(normalizeThumbnailSize(128.4)).toBe(128)
    expect(normalizeThumbnailSize(1)).toBe(THUMB_MIN_SIZE)
    expect(normalizeThumbnailSize(99999)).toBe(THUMB_MAX_SIZE)
  })
})

describe('缩略图服务：文件夹封面选择', () => {
  it('按名称自然排序取第一张图片；跳过隐藏文件、非图片与子目录', async () => {
    const dir = path.join(root, 'cover-natural')
    fs.mkdirSync(path.join(dir, 'sub.jpg'), { recursive: true }) // 名字像图片的目录要跳过
    fs.writeFileSync(path.join(dir, '.secret.jpg'), 'x')
    fs.writeFileSync(path.join(dir, '._meta.jpg'), 'x')
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'x')
    await makeImage(path.join(dir, 'img10.png'), 10, 10)
    await makeImage(path.join(dir, 'img2.png'), 10, 10)
    await makeImage(path.join(dir, 'b.png'), 10, 10)
    await makeImage(path.join(dir, 'A.png'), 10, 10)

    const cover = findFolderCover(dir)
    expect(cover).toBe(path.join(dir, 'A.png'))
  })

  it('无图片的文件夹返回 null；目录不存在也不抛错', () => {
    const empty = path.join(root, 'cover-empty')
    fs.mkdirSync(empty, { recursive: true })
    fs.writeFileSync(path.join(empty, 'readme.md'), 'x')
    expect(findFolderCover(empty)).toBeNull()
    expect(findFolderCover(path.join(root, 'no-such-dir'))).toBeNull()
  })
})

describe('缩略图服务：生成与缓存', () => {
  it('图片文件生成 webp 缩略图（等比完整缩放，不裁切），写入缓存并在二次请求命中', async () => {
    const dir = path.join(root, 'gen')
    fs.mkdirSync(dir, { recursive: true })
    const img = path.join(dir, 'photo.png')
    await makeImage(img, 300, 200)
    const cacheDir = path.join(root, 'cache-gen')
    process.env.FILE_MANAGER_THUMBNAIL_DIR = cacheDir

    const first = await getThumbnail(img, 256)
    expect(first).not.toBeNull()
    expect(first!.contentType).toBe('image/webp')
    const meta = await sharp(first!.data).metadata()
    expect(meta.format).toBe('webp')
    // 300x200 → 最长边 256，按比例 256x171（旧 cover 裁切会得到 256x256）
    expect(meta.width).toBe(256)
    expect(meta.height).toBe(171)

    const cacheFiles = fs.readdirSync(cacheDir).filter((n) => n.endsWith('.webp'))
    expect(cacheFiles).toHaveLength(1)

    // 第二次命中磁盘缓存（同一份内容）
    const second = await getThumbnail(img, 256)
    expect(second).not.toBeNull()
    expect(second!.data.equals(first!.data)).toBe(true)
    expect(fs.readdirSync(cacheDir).filter((n) => n.endsWith('.webp'))).toHaveLength(1)
  })

  it('文件夹取第一张图片作为封面生成缩略图（同样等比完整缩放）', async () => {
    const dir = path.join(root, 'folder-cover')
    fs.mkdirSync(dir, { recursive: true })
    await makeImage(path.join(dir, 'first.png'), 300, 200)
    await makeImage(path.join(dir, 'second.png'), 100, 100)
    process.env.FILE_MANAGER_THUMBNAIL_DIR = path.join(root, 'cache-folder')

    const result = await getThumbnail(dir, 128)
    expect(result).not.toBeNull()
    const meta = await sharp(result!.data).metadata()
    expect(meta.width).toBe(128)
    expect(meta.height).toBe(85)
  })

  it('等比完整缩放保留原图左右内容（不居中裁切）', async () => {
    const dir = path.join(root, 'no-crop')
    fs.mkdirSync(dir, { recursive: true })
    const img = path.join(dir, 'halves.png')
    await sharp({
      create: { width: 400, height: 200, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 200, height: 200, channels: 3, background: { r: 0, g: 0, b: 255 } },
          })
            .png()
            .toBuffer(),
          left: 200,
          top: 0,
        },
      ])
      .png()
      .toFile(img)
    process.env.FILE_MANAGER_THUMBNAIL_DIR = path.join(root, 'cache-no-crop')

    const result = await getThumbnail(img, 256)
    expect(result).not.toBeNull()
    const { data, info } = await sharp(result!.data)
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect(info.width).toBe(256)
    expect(info.height).toBe(128)
    const row = Math.floor(info.height / 2)
    const leftIdx = (row * info.width + 8) * info.channels
    const rightIdx = (row * info.width + info.width - 9) * info.channels
    // 左半红、右半蓝都保留：若按 cover 居中裁切，两侧原图内容会被裁掉
    expect(data[leftIdx]).toBeGreaterThan(data[leftIdx + 2])
    expect(data[rightIdx + 2]).toBeGreaterThan(data[rightIdx])
  })

  it('小图不会被放大（withoutEnlargement）', async () => {
    const dir = path.join(root, 'small')
    fs.mkdirSync(dir, { recursive: true })
    const img = path.join(dir, 'small.png')
    await makeImage(img, 50, 20)
    process.env.FILE_MANAGER_THUMBNAIL_DIR = path.join(root, 'cache-small')

    const result = await getThumbnail(img, 256)
    expect(result).not.toBeNull()
    const meta = await sharp(result!.data).metadata()
    expect(meta.width).toBe(50)
    expect(meta.height).toBe(20)
  })

  it('非图片文件 / 空文件夹 / 不存在的路径 → null', async () => {
    process.env.FILE_MANAGER_THUMBNAIL_DIR = path.join(root, 'cache-null')
    const dir = path.join(root, 'non-image')
    fs.mkdirSync(dir, { recursive: true })
    const txt = path.join(dir, 'plain.txt')
    fs.writeFileSync(txt, 'hello')
    const emptyDir = path.join(dir, 'empty')
    fs.mkdirSync(emptyDir)

    expect(await getThumbnail(txt, 256)).toBeNull()
    expect(await getThumbnail(emptyDir, 256)).toBeNull()
    expect(await getThumbnail(path.join(root, 'missing.png'), 256)).toBeNull()
  })

  it('扩展名是图片但内容损坏 → null（不抛错）', async () => {
    process.env.FILE_MANAGER_THUMBNAIL_DIR = path.join(root, 'cache-broken')
    const dir = path.join(root, 'broken-image')
    fs.mkdirSync(dir, { recursive: true })
    const bad = path.join(dir, 'bad.jpg')
    fs.writeFileSync(bad, Buffer.from('not an image at all'))
    expect(await getThumbnail(bad, 256)).toBeNull()
  })
})
