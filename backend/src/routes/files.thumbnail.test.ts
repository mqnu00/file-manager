import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'fs'
import path from 'path'
import request from 'supertest'
import sharp from 'sharp'
import app from '../app'
import { STORAGE_ROOT } from '../../test/setup'
import { createSession } from '../middleware/auth'

let authHeader: string

/** supertest 二进制响应解析：把响应体收成 Buffer */
function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (err: Error | null, data: Buffer) => void
): void {
  const chunks: Buffer[] = []
  res.on('data', (chunk: Buffer) => chunks.push(chunk))
  res.on('end', () => callback(null, Buffer.concat(chunks)))
}

async function makePng(
  filePath: string,
  width: number,
  height: number,
  rgb: [number, number, number]
) {
  await sharp({
    create: { width, height, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } },
  })
    .png()
    .toFile(filePath)
}

beforeAll(async () => {
  authHeader = `Bearer ${createSession()}`
  const dir = path.join(STORAGE_ROOT, 'thumbs')
  fs.mkdirSync(path.join(dir, 'album'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'empty-album'), { recursive: true })
  await makePng(path.join(dir, 'photo.png'), 400, 300, [200, 10, 10])
  fs.writeFileSync(path.join(dir, 'note.txt'), 'plain text')
  await makePng(path.join(dir, 'album', 'b.png'), 200, 200, [10, 10, 200])
  await makePng(path.join(dir, 'album', 'a.png'), 200, 200, [10, 200, 10])
})

describe('缩略图接口 GET /api/files/thumbnail', () => {
  it('未认证 → 401', async () => {
    const res = await request(app).get('/api/files/thumbnail').query({ path: 'thumbs/photo.png' })
    expect(res.status).toBe(401)
  })

  it('缺少 path → 400', async () => {
    const res = await request(app).get('/api/files/thumbnail').set('Authorization', authHeader)
    expect(res.status).toBe(400)
    expect(res.body.message).toBe('缺少 path 参数')
  })

  it('路径穿越 → 400', async () => {
    const res = await request(app)
      .get('/api/files/thumbnail')
      .query({ path: '../../etc/passwd' })
      .set('Authorization', authHeader)
    expect(res.status).toBe(400)
  })

  it('图片文件 → 200 webp 缩略图（默认 256）', async () => {
    const res = await request(app)
      .get('/api/files/thumbnail')
      .query({ path: 'thumbs/photo.png' })
      .set('Authorization', authHeader)
      .buffer(true)
      .parse(binaryParser)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('image/webp')
    const meta = await sharp(res.body as Buffer).metadata()
    expect(meta.format).toBe('webp')
    // 400x300 → 等比完整缩放为 256x192（不再居中裁切成 256x256）
    expect(meta.width).toBe(256)
    expect(meta.height).toBe(192)
  })

  it('size 参数生效（64）', async () => {
    const res = await request(app)
      .get('/api/files/thumbnail')
      .query({ path: 'thumbs/photo.png', size: 64 })
      .set('Authorization', authHeader)
      .buffer(true)
      .parse(binaryParser)
    expect(res.status).toBe(200)
    const meta = await sharp(res.body as Buffer).metadata()
    expect(meta.width).toBe(64)
    expect(meta.height).toBe(48)
  })

  it('文件夹 → 200，按名称取第一张图片生成封面', async () => {
    const res = await request(app)
      .get('/api/files/thumbnail')
      .query({ path: 'thumbs/album', size: 128 })
      .set('Authorization', authHeader)
      .buffer(true)
      .parse(binaryParser)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('image/webp')
    const meta = await sharp(res.body as Buffer).metadata()
    expect(meta.width).toBe(128)
    // 封面取 a.png（绿色），b.png 是蓝色——中心像素应偏绿
    const { data, info } = await sharp(res.body as Buffer)
      .raw()
      .toBuffer({ resolveWithObject: true })
    const idx =
      (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * info.channels
    expect(data[idx + 1]).toBeGreaterThan(data[idx + 2])
  })

  it('空文件夹 → 204（无缩略图）', async () => {
    const res = await request(app)
      .get('/api/files/thumbnail')
      .query({ path: 'thumbs/empty-album' })
      .set('Authorization', authHeader)
    expect(res.status).toBe(204)
  })

  it('非图片文件 → 204（无缩略图）', async () => {
    const res = await request(app)
      .get('/api/files/thumbnail')
      .query({ path: 'thumbs/note.txt' })
      .set('Authorization', authHeader)
    expect(res.status).toBe(204)
  })

  it('路径不存在 → 400', async () => {
    const res = await request(app)
      .get('/api/files/thumbnail')
      .query({ path: 'thumbs/nope.png' })
      .set('Authorization', authHeader)
    expect(res.status).toBe(400)
  })
})

describe('文件夹封面原图令牌 POST /api/files/token', () => {
  it('传入文件夹 → 自动解析为封面图（按名称排序第一张图片）并签发流令牌', async () => {
    const tokenRes = await request(app)
      .post('/api/files/token')
      .set('Authorization', authHeader)
      .send({ path: 'thumbs/album' })
    expect(tokenRes.status).toBe(200)
    const token = tokenRes.body.token
    expect(typeof token).toBe('string')

    const streamRes = await request(app)
      .get(`/api/files/stream?token=${token}`)
      .buffer(true)
      .parse(binaryParser)
    expect(streamRes.status).toBe(200)
    expect(streamRes.headers['content-type']).toContain('image/png')
    const meta = await sharp(streamRes.body as Buffer).metadata()
    expect(meta.width).toBe(200)
    expect(meta.height).toBe(200)
    // 封面应取 a.png（绿色），不是 b.png（蓝色）
    const { data, info } = await sharp(streamRes.body as Buffer)
      .raw()
      .toBuffer({ resolveWithObject: true })
    const idx =
      (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * info.channels
    expect(data[idx + 1]).toBeGreaterThan(data[idx + 2])
  })

  it('文件夹内没有图片 → 404', async () => {
    const res = await request(app)
      .post('/api/files/token')
      .set('Authorization', authHeader)
      .send({ path: 'thumbs/empty-album' })
    expect(res.status).toBe(404)
  })
})
