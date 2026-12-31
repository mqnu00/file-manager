import { afterEach, describe, expect, it, vi } from 'vitest'
import { goViewerHome } from './viewer-page-shell'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('查看页「返回」导航', () => {
  it('显式替换到主页路由（不依赖 window.history.back）', () => {
    const replace = vi.fn(() => Promise.resolve())
    const back = vi.fn()
    vi.stubGlobal('window', { history: { back } })
    const ctx = {
      router: { replace },
    } as unknown as Parameters<typeof goViewerHome>[0]

    goViewerHome(ctx)

    expect(back).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith('/')
  })
})
