import { describe, it, expect } from 'vitest'
import {
  LIGHTBOX_MAX_SCALE,
  LIGHTBOX_MIN_SCALE,
  clampLightboxOffset,
  clampLightboxScale,
  lightboxFitSize,
  resolvePinch,
  zoomLightboxOffset,
} from './zoom'

describe('clampLightboxScale', () => {
  it('夹取到 50%–500% 并保留两位小数', () => {
    expect(clampLightboxScale(0.1)).toBe(LIGHTBOX_MIN_SCALE)
    expect(clampLightboxScale(9)).toBe(LIGHTBOX_MAX_SCALE)
    expect(clampLightboxScale(1.234)).toBe(1.23)
    expect(clampLightboxScale(2)).toBe(2)
    expect(clampLightboxScale(0.5)).toBe(0.5)
    expect(clampLightboxScale(5)).toBe(5)
  })

  it('非法值回退到 100%', () => {
    expect(clampLightboxScale(Number.NaN)).toBe(1)
    expect(clampLightboxScale(Number.POSITIVE_INFINITY)).toBe(1)
    expect(clampLightboxScale(Number.NEGATIVE_INFINITY)).toBe(1)
  })
})

describe('zoomLightboxOffset', () => {
  it('以图片中心为锚点缩放时偏移按比例放大', () => {
    const next = zoomLightboxOffset(1, 2, 10, -20, { x: 0, y: 0 })
    expect(next).toEqual({ x: 20, y: -40 })
  })

  it('以鼠标位置为锚点缩放时锚点下的画面内容保持不动', () => {
    // 锚点相对中心 (100, 50)，1x 无偏移 → 图像坐标 (100,50)；2x 后应仍在锚点下
    const next = zoomLightboxOffset(1, 2, 0, 0, { x: 100, y: 50 })
    expect(next).toEqual({ x: -100, y: -50 })
    expect((100 - next.x) / 2).toBe(100)
    expect((50 - next.y) / 2).toBe(50)
  })

  it('缩小与非法参数', () => {
    const next = zoomLightboxOffset(2, 1, -100, -50, { x: 100, y: 50 })
    expect(next).toEqual({ x: 0, y: 0 })
    expect(zoomLightboxOffset(0, 2, 5, 5, { x: 0, y: 0 })).toEqual({ x: 5, y: 5 })
  })
})

describe('lightboxFitSize', () => {
  it('大图按内容区等比缩小', () => {
    expect(lightboxFitSize(4000, 3000, 1200, 800)).toEqual({ width: 1066.6666666666667, height: 800 })
  })

  it('小图保持原始尺寸不放大', () => {
    expect(lightboxFitSize(400, 300, 1200, 800)).toEqual({ width: 400, height: 300 })
  })

  it('尺寸未知时返回 0', () => {
    expect(lightboxFitSize(0, 300, 1200, 800)).toEqual({ width: 0, height: 0 })
    expect(lightboxFitSize(400, 300, 0, 800)).toEqual({ width: 0, height: 0 })
  })
})

describe('clampLightboxOffset', () => {
  it('放大后限制在图片覆盖范围内', () => {
    // 基础显示 1000，内容区 1000，2x → 可偏移 ±500
    expect(clampLightboxOffset(800, 1000, 1000, 2)).toBe(500)
    expect(clampLightboxOffset(-800, 1000, 1000, 2)).toBe(-500)
    expect(clampLightboxOffset(300, 1000, 1000, 2)).toBe(300)
  })

  it('未放大时归零居中', () => {
    expect(clampLightboxOffset(120, 1000, 500, 1)).toBe(0)
    expect(clampLightboxOffset(120, 1000, 1000, 0.5)).toBe(0)
  })

  it('非法输入返回 0', () => {
    expect(clampLightboxOffset(Number.NaN, 1000, 1000, 2)).toBe(0)
    expect(clampLightboxOffset(100, 0, 1000, 2)).toBe(0)
    expect(clampLightboxOffset(100, 1000, 0, 2)).toBe(0)
    expect(clampLightboxOffset(100, 1000, 1000, 0)).toBe(0)
  })
})

describe('resolvePinch', () => {
  it('双指拉开 2 倍 → 缩放 2 倍', () => {
    const result = resolvePinch(
      { scale: 1, offsetX: 0, offsetY: 0, midX: 0, midY: 0, dist: 100 },
      { x: 0, y: 0 },
      200
    )
    expect(result).toEqual({ scale: 2, offsetX: 0, offsetY: 0 })
  })

  it('双指中点移动时画面跟随平移', () => {
    const result = resolvePinch(
      { scale: 1, offsetX: 0, offsetY: 0, midX: 0, midY: 0, dist: 100 },
      { x: 30, y: -20 },
      100
    )
    expect(result).toEqual({ scale: 1, offsetX: 30, offsetY: -20 })
  })

  it('捏合缩放后锚点下的画面内容跟随中点', () => {
    // 起始中点 (60, 0)、偏移 (0,0)、1x；当前中点 (60, 0)、间距 2 倍 → 2x，偏移 (60 - 60*2) = -60
    const result = resolvePinch(
      { scale: 1, offsetX: 0, offsetY: 0, midX: 60, midY: 0, dist: 100 },
      { x: 60, y: 0 },
      200
    )
    expect(result).toEqual({ scale: 2, offsetX: -60, offsetY: 0 })
  })

  it('缩放被夹取在 50%–500%', () => {
    const zoomIn = resolvePinch(
      { scale: 4, offsetX: 0, offsetY: 0, midX: 0, midY: 0, dist: 100 },
      { x: 0, y: 0 },
      400
    )
    expect(zoomIn?.scale).toBe(LIGHTBOX_MAX_SCALE)
    const zoomOut = resolvePinch(
      { scale: 0.6, offsetX: 0, offsetY: 0, midX: 0, midY: 0, dist: 100 },
      { x: 0, y: 0 },
      20
    )
    expect(zoomOut?.scale).toBe(LIGHTBOX_MIN_SCALE)
  })

  it('间距非法返回 null', () => {
    const start = { scale: 1, offsetX: 0, offsetY: 0, midX: 0, midY: 0, dist: 100 }
    expect(resolvePinch(start, { x: 0, y: 0 }, 0)).toBeNull()
    expect(resolvePinch(start, { x: 0, y: 0 }, Number.NaN)).toBeNull()
    expect(resolvePinch({ ...start, dist: 0 }, { x: 0, y: 0 }, 100)).toBeNull()
  })
})
