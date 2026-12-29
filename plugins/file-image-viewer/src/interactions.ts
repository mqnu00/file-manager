/**
 * 轻量交互判定（纯函数，可单测）：点击左右侧翻页、滑动方向、点击/拖拽区分。
 *
 * 全屏查看器与舞台共用这里的阈值，保证桌面点击与移动端触摸行为一致。
 */

export type NavDirection = 'prev' | 'next'

/** 判定为横向滑动所需的最小水平位移（px） */
export const SWIPE_THRESHOLD = 48
/** 位移不超过该值视为点击，超过则视为拖拽（px） */
export const TAP_SLOP = 10
/** 横向滑动要求水平位移至少为垂直位移的该倍数，避免斜向拖拽误触发翻页 */
export const SWIPE_ASPECT = 1.2

/**
 * 根据一次指针手势的位移判断是否翻页。
 * 左滑（dx < 0）下一张、右滑（dx > 0）上一张；位移不足或纵向主导时返回 null。
 */
export function resolveSwipe(
  dx: number,
  dy: number,
  threshold = SWIPE_THRESHOLD
): NavDirection | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null
  if (Math.abs(dx) < threshold) return null
  if (Math.abs(dx) <= Math.abs(dy) * SWIPE_ASPECT) return null
  return dx > 0 ? 'prev' : 'next'
}

/**
 * 按点击位置在容器中的水平比例判断翻页方向：
 * 左半边（ratio < 0.5）上一张，右半边下一张；落点不在容器内返回 null。
 */
export function resolveSideClick(
  clientX: number,
  left: number,
  width: number
): NavDirection | null {
  if (!Number.isFinite(clientX) || !Number.isFinite(left)) return null
  if (!(width > 0)) return null
  const ratio = (clientX - left) / width
  if (ratio < 0 || ratio > 1) return null
  return ratio < 0.5 ? 'prev' : 'next'
}

/** 位移是否只算一次点击（未达到拖拽阈值） */
export function isTapMove(dx: number, dy: number, slop = TAP_SLOP): boolean {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false
  return Math.hypot(dx, dy) <= slop
}

/** 把判定方向分派给上一张/下一张回调 */
export function applyDirection(
  dir: NavDirection | null,
  goPrev: () => void,
  goNext: () => void
): boolean {
  if (dir === 'prev') {
    goPrev()
    return true
  }
  if (dir === 'next') {
    goNext()
    return true
  }
  return false
}
