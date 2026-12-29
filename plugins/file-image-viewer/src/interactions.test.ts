import { describe, it, expect, vi } from 'vitest'
import {
  resolveSwipe,
  resolveSideClick,
  isTapMove,
  applyDirection,
  SWIPE_THRESHOLD,
} from './interactions'

describe('resolveSwipe', () => {
  it('右滑上一张、左滑下一张', () => {
    expect(resolveSwipe(80, 4)).toBe('prev')
    expect(resolveSwipe(-80, -4)).toBe('next')
  })
  it('位移不足阈值不翻页', () => {
    expect(resolveSwipe(SWIPE_THRESHOLD - 1, 0)).toBeNull()
    expect(resolveSwipe(-(SWIPE_THRESHOLD - 1), 0)).toBeNull()
  })
  it('纵向/斜向主导不翻页', () => {
    expect(resolveSwipe(80, 90)).toBeNull()
    expect(resolveSwipe(-60, 60)).toBeNull()
    expect(resolveSwipe(0, 120)).toBeNull()
  })
  it('水平主导但略斜可以翻页', () => {
    expect(resolveSwipe(80, 20)).toBe('prev')
    expect(resolveSwipe(-80, -20)).toBe('next')
  })
  it('非法数值返回 null', () => {
    expect(resolveSwipe(Number.NaN, 0)).toBeNull()
    expect(resolveSwipe(10, Number.POSITIVE_INFINITY)).toBeNull()
  })
})

describe('resolveSideClick', () => {
  it('左半边上一张、右半边下一张', () => {
    expect(resolveSideClick(100, 0, 400)).toBe('prev')
    expect(resolveSideClick(199, 0, 400)).toBe('prev')
    expect(resolveSideClick(200, 0, 400)).toBe('next')
    expect(resolveSideClick(390, 0, 400)).toBe('next')
  })
  it('容器有偏移时按实际边界判断', () => {
    expect(resolveSideClick(150, 100, 200)).toBe('prev')
    expect(resolveSideClick(260, 100, 200)).toBe('next')
    expect(resolveSideClick(200, 100, 200)).toBe('next')
  })
  it('落点在容器外或宽度非法返回 null', () => {
    expect(resolveSideClick(-1, 0, 400)).toBeNull()
    expect(resolveSideClick(401, 0, 400)).toBeNull()
    expect(resolveSideClick(100, 0, 0)).toBeNull()
    expect(resolveSideClick(100, 0, -5)).toBeNull()
  })
})

describe('isTapMove', () => {
  it('小位移视为点击、大位移视为拖拽', () => {
    expect(isTapMove(0, 0)).toBe(true)
    expect(isTapMove(5, 5)).toBe(true)
    expect(isTapMove(11, 0)).toBe(false)
    expect(isTapMove(0, -30)).toBe(false)
  })
})

describe('applyDirection', () => {
  it('按方向调用对应回调并返回是否命中', () => {
    const goPrev = vi.fn()
    const goNext = vi.fn()
    expect(applyDirection('prev', goPrev, goNext)).toBe(true)
    expect(goPrev).toHaveBeenCalledTimes(1)
    expect(applyDirection('next', goPrev, goNext)).toBe(true)
    expect(goNext).toHaveBeenCalledTimes(1)
    expect(applyDirection(null, goPrev, goNext)).toBe(false)
  })
})
