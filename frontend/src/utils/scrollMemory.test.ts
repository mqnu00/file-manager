import { beforeEach, describe, expect, it } from 'vitest'
import { clearScrollPositions, getScrollPosition, saveScrollPosition } from './scrollMemory'

describe('scrollMemory', () => {
  beforeEach(() => {
    clearScrollPositions()
  })

  it('按目录路径保存并读取滚动位置', () => {
    saveScrollPosition('a/b', 240)
    saveScrollPosition('', 60)
    expect(getScrollPosition('a/b')).toBe(240)
    expect(getScrollPosition('')).toBe(60)
    expect(getScrollPosition('other')).toBeUndefined()
  })

  it('非法数值按 0 处理', () => {
    saveScrollPosition('a', -10)
    saveScrollPosition('b', Number.NaN)
    expect(getScrollPosition('a')).toBe(0)
    expect(getScrollPosition('b')).toBe(0)
  })
})
