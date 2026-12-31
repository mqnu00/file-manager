/**
 * 全屏查看层（灯箱）的缩放/平移纯函数与常量（可单测）。
 *
 * 坐标约定：
 * - 缩放值 1 表示「适应窗口」的 100%；
 * - 偏移量 (offsetX, offsetY) 相对图片中心（即舞台内容区中心），单位 CSS px；
 * - 锚点坐标 (anchorX, anchorY) 同样是相对该中心的视口坐标。
 */

/** 全屏层最小缩放（50%） */
export const LIGHTBOX_MIN_SCALE = 0.5
/** 全屏层最大缩放（500%） */
export const LIGHTBOX_MAX_SCALE = 5
/** 超过该缩放值（放大状态）才允许单指/鼠标拖动平移 */
export const LIGHTBOX_PAN_THRESHOLD = 1.0001

export interface Point {
  x: number
  y: number
}

export interface PinchStart {
  scale: number
  offsetX: number
  offsetY: number
  /** 起始双指中点在舞台内容区坐标系中的位置（相对中心） */
  midX: number
  midY: number
  /** 起始双指间距（px，至少为 1） */
  dist: number
}

/** 夹取缩放值并保留两位小数；非法值回退到 100% */
export function clampLightboxScale(value: number): number {
  if (!Number.isFinite(value)) return 1
  const clamped = Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, value))
  return Number(clamped.toFixed(2))
}

/**
 * 以指定锚点缩放：保持锚点下的画面内容不动。
 * 公式：offset' = (offset - anchor) * (newScale / oldScale) + anchor
 */
export function zoomLightboxOffset(
  prevScale: number,
  nextScale: number,
  offsetX: number,
  offsetY: number,
  anchor: Point
): Point {
  if (!(prevScale > 0) || !Number.isFinite(nextScale)) return { x: offsetX, y: offsetY }
  const ratio = nextScale / prevScale
  return {
    x: (offsetX - anchor.x) * ratio + anchor.x,
    y: (offsetY - anchor.y) * ratio + anchor.y,
  }
}

/** 100% 缩放时图片按 contain 规则适配内容区后的尺寸（小图不放大） */
export function lightboxFitSize(
  naturalW: number,
  naturalH: number,
  contentW: number,
  contentH: number
): { width: number; height: number } {
  if (
    !(naturalW > 0) ||
    !(naturalH > 0) ||
    !(contentW > 0) ||
    !(contentH > 0) ||
    !Number.isFinite(naturalW) ||
    !Number.isFinite(naturalH)
  ) {
    return { width: 0, height: 0 }
  }
  const fit = Math.min(1, contentW / naturalW, contentH / naturalH)
  return { width: naturalW * fit, height: naturalH * fit }
}

/** 把单轴偏移限制在「图片覆盖范围内」，避免把图片拖出可视区；未放大时归零居中 */
export function clampLightboxOffset(
  offset: number,
  contentSize: number,
  baseSize: number,
  scale: number
): number {
  if (!Number.isFinite(offset) || !(contentSize > 0) || !(baseSize > 0) || !(scale > 0)) return 0
  const max = Math.max(0, (baseSize * scale - contentSize) / 2)
  if (!Number.isFinite(max)) return 0
  return Math.min(max, Math.max(-max, offset))
}

/**
 * 双指捏合：按双指间距变化缩放，并跟随双指中点平移。
 * 起始中点下的画面内容保持跟随当前中点。
 */
export function resolvePinch(
  start: PinchStart,
  currentMid: Point,
  currentDist: number
): { scale: number; offsetX: number; offsetY: number } | null {
  if (!(start.scale > 0) || !(start.dist > 0) || !(currentDist > 0)) return null
  if (!Number.isFinite(currentDist) || !Number.isFinite(currentMid.x) || !Number.isFinite(currentMid.y)) {
    return null
  }
  const scale = clampLightboxScale(start.scale * (currentDist / start.dist))
  return {
    scale,
    offsetX: currentMid.x - (start.midX - start.offsetX / start.scale) * scale,
    offsetY: currentMid.y - (start.midY - start.offsetY / start.scale) * scale,
  }
}
