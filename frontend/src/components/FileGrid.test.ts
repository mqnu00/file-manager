import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import FileGrid from './FileGrid.vue'
import { getFileOpenApi } from '@/platform/fileOpen'
import { clearThumbnailCache } from '@/utils/thumbnail'
import type { FileItem } from '@/types'

vi.mock('@/api/file', () => ({
  getThumbnail: vi.fn(),
}))

const { mockedCreateToken } = vi.hoisted(() => ({
  mockedCreateToken: vi.fn(),
}))

vi.mock('@/api/fileIO', () => ({
  createToken: mockedCreateToken,
  streamUrl: (token: string) => `/api/files/stream?token=${encodeURIComponent(token)}`,
}))

import { getThumbnail } from '@/api/file'

const mockedGetThumbnail = vi.mocked(getThumbnail)

const baseFiles: FileItem[] = [
  { name: 'album', path: 'album', isDirectory: true, size: 0, modified: '2026-08-01T00:00:00Z' },
  {
    name: 'photo.png',
    path: 'photo.png',
    isDirectory: false,
    size: 1234,
    modified: '2026-08-01T00:00:00Z',
  },
  {
    name: 'notes.txt',
    path: 'notes.txt',
    isDirectory: false,
    size: 42,
    modified: '2026-08-01T00:00:00Z',
  },
]

let objectUrlSeq = 0
/** 测试用 Image：控制原图预加载成功/失败/挂起 */
let imageLoadBehavior: 'load' | 'error' | 'pending' = 'pending'

class MockImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  private _src = ''
  get src(): string {
    return this._src
  }
  set src(value: string) {
    this._src = value
    if (imageLoadBehavior === 'load') Promise.resolve().then(() => this.onload?.())
    if (imageLoadBehavior === 'error') Promise.resolve().then(() => this.onerror?.())
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  clearThumbnailCache()
  objectUrlSeq = 0
  imageLoadBehavior = 'pending'
  mockedCreateToken.mockReset()
  mockedCreateToken.mockResolvedValue('tok')
  vi.stubGlobal('Image', MockImage)
  // jsdom 未实现 object URL：提供可断言的桩
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => `blob:thumb-${++objectUrlSeq}`),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
  mockedGetThumbnail.mockImplementation((path: string) => {
    if (path === 'notes.txt') return Promise.reject(new Error('not an image'))
    return Promise.resolve(new Blob(['x'], { type: 'image/webp' }))
  })
  const api = getFileOpenApi()
  for (const h of api.list()) api.unregister(h.id)
})

async function mountGrid(files: FileItem[] = baseFiles, extraProps: Record<string, unknown> = {}) {
  const wrapper = mount(FileGrid, {
    props: { files, loading: false, selectedPaths: [], ...extraProps },
  })
  await flushPromises()
  return wrapper
}

const tile = (wrapper: ReturnType<typeof mount>, path: string) =>
  wrapper.find(`.grid-tile[data-path="${path}"]`)

describe('FileGrid.vue', () => {
  it('渲染文件与文件夹名称；空列表显示空文件夹', async () => {
    const wrapper = await mountGrid()
    expect(wrapper.findAll('.grid-tile')).toHaveLength(3)
    expect(wrapper.text()).toContain('album')
    expect(wrapper.text()).toContain('photo.png')
    expect(wrapper.text()).toContain('notes.txt')

    const empty = await mountGrid([])
    expect(empty.find('.grid-empty').text()).toBe('空文件夹')
    const emptySearch = await mountGrid([], { searchQuery: 'x' })
    expect(emptySearch.find('.grid-empty').text()).toBe('无匹配的文件')
  })

  it('为图片文件与文件夹请求缩略图并渲染 img；普通文件不请求', async () => {
    const wrapper = await mountGrid()
    expect(mockedGetThumbnail).toHaveBeenCalledWith('album', 256)
    expect(mockedGetThumbnail).toHaveBeenCalledWith('photo.png', 256)
    expect(mockedGetThumbnail).not.toHaveBeenCalledWith('notes.txt', 256)

    const imgs = wrapper.findAll('.tile-thumb-img')
    expect(imgs).toHaveLength(2)
    expect(imgs.map((i) => i.attributes('alt')).sort()).toEqual(['album', 'photo.png'])
    expect(imgs.every((i) => i.attributes('src')?.startsWith('blob:thumb-'))).toBe(true)

    // 非图片文件显示文档图标，没有 img
    expect(tile(wrapper, 'notes.txt').find('.tile-thumb-img').exists()).toBe(false)
    expect(tile(wrapper, 'notes.txt').find('.tile-fallback-icon').exists()).toBe(true)
  })

  it('缩略图加载失败回退为图标，且同一文件不重复请求', async () => {
    mockedGetThumbnail.mockRejectedValue(new Error('404'))
    const wrapper = await mountGrid()
    expect(wrapper.findAll('.tile-thumb-img')).toHaveLength(0)
    // 目录 + 图片各请求一次
    expect(mockedGetThumbnail).toHaveBeenCalledTimes(2)
    expect(tile(wrapper, 'album').find('.tile-fallback-icon').exists()).toBe(true)

    // 重新挂载同一批文件：失败已记忆，不再请求
    mockedGetThumbnail.mockClear()
    await mountGrid()
    expect(mockedGetThumbnail).not.toHaveBeenCalled()
  })

  it('单击选中单个；Ctrl 点击切换选中', async () => {
    const wrapper = await mountGrid()
    await tile(wrapper, 'photo.png').trigger('click')
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([['photo.png']])

    await wrapper.setProps({ selectedPaths: ['photo.png'] })
    await tile(wrapper, 'notes.txt').trigger('click', { ctrlKey: true })
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([['photo.png', 'notes.txt']])

    // 再次 Ctrl 点击已选中项 → 取消选中
    await wrapper.setProps({ selectedPaths: ['photo.png', 'notes.txt'] })
    await tile(wrapper, 'photo.png').trigger('click', { ctrlKey: true })
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([['notes.txt']])
  })

  it('Shift 点击：从上次点击项到当前项的区间全选（跳过 broken）', async () => {
    const broken: FileItem = {
      name: 'bad',
      path: 'bad',
      isDirectory: false,
      size: 0,
      modified: '',
      broken: true,
    }
    const files: FileItem[] = [baseFiles[0], baseFiles[1], broken, baseFiles[2]]
    const wrapper = await mountGrid(files)

    // 首次单击 album 作为锚点
    await tile(wrapper, 'album').trigger('click')
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([['album']])
    await wrapper.setProps({ selectedPaths: ['album'] })

    await tile(wrapper, 'notes.txt').trigger('click', { shiftKey: true })
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([
      ['album', 'photo.png', 'notes.txt'],
    ])
  })

  it('选中的 tile 带 is-selected 标记；背景点击清空选中', async () => {
    const wrapper = await mountGrid(baseFiles, { selectedPaths: ['photo.png'] })
    expect(tile(wrapper, 'photo.png').classes()).toContain('is-selected')
    expect(tile(wrapper, 'album').classes()).not.toContain('is-selected')

    await wrapper.find('.file-grid').trigger('click')
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([[]])
  })

  it('双击文件夹触发 open；双击文件分发给打开 handler；broken 不打开', async () => {
    const open = vi.fn()
    getFileOpenApi().register({
      id: 'test-viewer',
      canOpen: (f: FileItem) => f.name.endsWith('.txt'),
      open,
    })
    const wrapper = await mountGrid()

    await tile(wrapper, 'album').trigger('dblclick')
    expect(wrapper.emitted('open')?.[0]).toEqual(['album'])

    await tile(wrapper, 'notes.txt').trigger('dblclick')
    expect(open).toHaveBeenCalledTimes(1)
    expect(open.mock.calls[0][0]).toMatchObject({ name: 'notes.txt' })

    // 不可打开的文件无副作用
    await tile(wrapper, 'photo.png').trigger('dblclick')
    expect(open).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('open')).toHaveLength(1)
  })

  it('可打开文件带 is-openable 标记；broken 文件不可选中、不可打开并显示失效', async () => {
    const open = vi.fn()
    getFileOpenApi().register({
      id: 'test-viewer',
      canOpen: (f: FileItem) => f.name.endsWith('.txt'),
      open,
    })
    const broken: FileItem = {
      name: 'link',
      path: 'link',
      isDirectory: false,
      size: 0,
      modified: '',
      broken: true,
    }
    const wrapper = await mountGrid([...baseFiles, broken])

    expect(tile(wrapper, 'notes.txt').find('.tile-name').classes()).toContain('is-openable')
    expect(tile(wrapper, 'photo.png').find('.tile-name').classes()).not.toContain('is-openable')

    const brokenTile = tile(wrapper, 'link')
    expect(brokenTile.text()).toContain('失效')
    await brokenTile.trigger('click')
    await brokenTile.trigger('dblclick')
    expect(wrapper.emitted('selectionChange')).toBeUndefined()
    expect(wrapper.emitted('open')).toBeUndefined()
    expect(open).not.toHaveBeenCalled()
  })

  it('右键触发 contextmenu，并先选中未选中的项', async () => {
    const wrapper = await mountGrid()
    const preventDefault = vi.fn()
    const stopPropagation = vi.fn()
    await tile(wrapper, 'photo.png').trigger('contextmenu', { preventDefault, stopPropagation })

    expect(preventDefault).toHaveBeenCalled()
    expect(stopPropagation).toHaveBeenCalled()
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([['photo.png']])
    expect(wrapper.emitted('contextmenu')).toHaveLength(1)
    expect(wrapper.emitted('contextmenu')?.[0][1]).toMatchObject({ path: 'photo.png' })
  })

  it('搜索高亮命中且对文件名做 HTML 转义', async () => {
    const files: FileItem[] = [
      {
        name: '<b>a</b>.txt',
        path: 'x.txt',
        isDirectory: false,
        size: 1,
        modified: '',
      },
    ]
    const wrapper = await mountGrid(files, { searchQuery: 'a' })
    const name = tile(wrapper, 'x.txt').find('.tile-name')
    expect(name.text()).toBe('<b>a</b>.txt')
    expect(name.find('.search-highlight').text()).toBe('a')
    expect(name.find('b').exists()).toBe(false)
  })

  it('文件列表刷新后，已不存在的选中项被清理', async () => {
    const wrapper = await mountGrid(baseFiles, { selectedPaths: ['album', 'notes.txt'] })
    await wrapper.setProps({ files: [baseFiles[0]] })
    await flushPromises()
    expect(wrapper.emitted('selectionChange')?.at(-1)).toEqual([['album']])
  })
})

describe('FileGrid.vue 移动端', () => {
  const originalWidth = window.innerWidth

  function setWidth(width: number) {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: width,
    })
  }

  afterEach(() => {
    setWidth(originalWidth)
  })

  it('窄屏渲染 tile 复选框与更多按钮，宽屏不渲染', async () => {
    setWidth(390)
    const mobile = await mountGrid()
    const mobileTile = tile(mobile, 'photo.png')
    expect(mobileTile.find('.tile-select input[type="checkbox"]').exists()).toBe(true)
    expect(mobileTile.find('.tile-more').exists()).toBe(true)
    mobile.unmount()

    setWidth(1024)
    const desktop = await mountGrid()
    expect(desktop.find('.tile-select').exists()).toBe(false)
    expect(desktop.find('.tile-more').exists()).toBe(false)
  })

  it('移动端单击 tile 直接打开：文件夹进入目录，文件走打开 handler，不改变选中', async () => {
    setWidth(390)
    const open = vi.fn()
    getFileOpenApi().register({
      id: 'test-viewer',
      canOpen: (f: FileItem) => f.name.endsWith('.txt'),
      open,
    })
    const wrapper = await mountGrid()

    await tile(wrapper, 'album').trigger('click')
    expect(wrapper.emitted('open')?.[0]).toEqual(['album'])
    expect(wrapper.emitted('selectionChange')).toBeUndefined()

    await tile(wrapper, 'notes.txt').trigger('click')
    expect(open).toHaveBeenCalledTimes(1)
    expect(open.mock.calls[0][0]).toMatchObject({ path: 'notes.txt' })

    // 无 handler 的文件点击无副作用
    await tile(wrapper, 'photo.png').trigger('click')
    expect(open).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('selectionChange')).toBeUndefined()
  })

  it('移动端连点/双击不重复打开', async () => {
    setWidth(390)
    const wrapper = await mountGrid()
    const el = tile(wrapper, 'album').element as HTMLElement
    // jsdom 的 MouseEvent 支持 detail（VTU trigger 的 options 无法设置只读 getter）
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }))
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    expect(wrapper.emitted('open')).toHaveLength(1)
    expect(wrapper.emitted('open')?.[0]).toEqual(['album'])
  })

  it('移动端复选框勾选/取消触发 selectionChange，不触发打开', async () => {
    setWidth(390)
    const wrapper = await mountGrid()

    // 点击复选框容器不冒泡到 tile
    await tile(wrapper, 'album').find('.tile-select').trigger('click')
    expect(wrapper.emitted('open')).toBeUndefined()

    const checkbox = tile(wrapper, 'album').find('.tile-select input[type="checkbox"]')
    await checkbox.setValue(true)
    expect(wrapper.emitted('selectionChange')?.[0]).toEqual([['album']])
    expect(wrapper.emitted('open')).toBeUndefined()

    await wrapper.setProps({ selectedPaths: ['album'] })
    await checkbox.setValue(false)
    expect(wrapper.emitted('selectionChange')?.[1]).toEqual([[]])
    expect(wrapper.emitted('open')).toBeUndefined()
  })

  it('移动端「更多」按钮触发 contextmenu，不打开也不改变选中', async () => {
    setWidth(390)
    const wrapper = await mountGrid()
    const more = tile(wrapper, 'photo.png').find('.tile-more')
    expect(more.attributes('aria-label')).toBe('更多操作：photo.png')

    await more.trigger('click')
    expect(wrapper.emitted('open')).toBeUndefined()
    expect(wrapper.emitted('selectionChange')).toBeUndefined()
    expect(wrapper.emitted('contextmenu')).toHaveLength(1)
    expect(wrapper.emitted('contextmenu')?.[0]?.[1]).toMatchObject({ path: 'photo.png' })
  })

  it('移动端 broken tile 不可打开、不可选中，复选框禁用', async () => {
    setWidth(390)
    const broken: FileItem = {
      name: 'link',
      path: 'link',
      isDirectory: false,
      size: 0,
      modified: '',
      broken: true,
    }
    const wrapper = await mountGrid([broken])
    const brokenTile = tile(wrapper, 'link')
    const checkbox = brokenTile.find('.tile-select input[type="checkbox"]')
    expect((checkbox.element as HTMLInputElement).disabled).toBe(true)

    await brokenTile.trigger('click')
    await brokenTile.trigger('dblclick')
    expect(wrapper.emitted('open')).toBeUndefined()
    expect(wrapper.emitted('selectionChange')).toBeUndefined()
  })
})

describe('FileGrid.vue 缩略图全屏预览', () => {
  const originalWidth = window.innerWidth
  const originalHeight = window.innerHeight

  function setWidth(width: number) {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: width,
    })
  }

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: originalWidth,
    })
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: originalHeight,
    })
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.querySelectorAll('.grid-preview').forEach((el) => el.remove())
  })

  const preview = () => document.body.querySelector('.grid-preview')
  const previewImg = () => document.body.querySelector('.grid-preview-img') as HTMLElement | null
  const thumbOf = (wrapper: ReturnType<typeof mount>, path: string) =>
    tile(wrapper, path).find('.tile-thumb')

  const transformScale = () => {
    const transform = previewImg()?.style.transform ?? ''
    const match = /scale\(([\d.]+)\)/.exec(transform)
    return match ? Number(match[1]) : 1
  }
  const zoomText = () =>
    document.body.querySelector('.grid-preview-ctl-scale')?.textContent?.trim() ?? ''

  function dispatchTouch(target: Element, type: string, touches: Partial<Touch>[] = []) {
    const event = new Event(type, { bubbles: true, cancelable: true }) as unknown as TouchEvent
    Object.defineProperty(event, 'touches', { value: touches })
    target.dispatchEvent(event)
    return event
  }

  function clickEl(el: Element) {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }

  async function openDesktopPreview(wrapper: ReturnType<typeof mount>, path = 'photo.png') {
    await thumbOf(wrapper, path).trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(2000)
    await nextTick()
    expect(preview()).not.toBeNull()
  }

  it('桌面端：悬浮缩略图 2 秒后全屏显示；鼠标移动不消失，点击全屏图片后消失', async () => {
    vi.useFakeTimers()
    const wrapper = await mountGrid()

    await thumbOf(wrapper, 'photo.png').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(1999)
    expect(preview()).toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    await nextTick()
    expect(preview()).not.toBeNull()
    expect(previewImg()?.getAttribute('src')).toContain('blob:thumb-')

    // 鼠标移动不再关闭预览
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 120, clientY: 80 }))
    await nextTick()
    expect(preview()).not.toBeNull()

    // 点击全屏图片 → 关闭
    clickEl(previewImg()!)
    await nextTick()
    expect(preview()).toBeNull()

    // 关闭后指针仍在缩略图上：本次悬浮不再自动弹出，需离开后重新悬浮
    await vi.advanceTimersByTimeAsync(2500)
    expect(preview()).toBeNull()
    await thumbOf(wrapper, 'photo.png').trigger('mouseleave')
    await thumbOf(wrapper, 'photo.png').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(2000)
    await nextTick()
    expect(preview()).not.toBeNull()
    wrapper.unmount()
  })

  it('桌面端：悬浮不足 2 秒离开则取消；非图片不触发', async () => {
    vi.useFakeTimers()
    const wrapper = await mountGrid()
    const thumb = thumbOf(wrapper, 'photo.png')

    await thumb.trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(1500)
    await thumb.trigger('mouseleave')
    await vi.advanceTimersByTimeAsync(3000)
    expect(preview()).toBeNull()

    await thumbOf(wrapper, 'notes.txt').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(3000)
    expect(preview()).toBeNull()
    wrapper.unmount()
  })

  it('原图令牌加载成功后替换缩略图，失败则保留缩略图', async () => {
    vi.useFakeTimers()
    imageLoadBehavior = 'load'
    const wrapper = await mountGrid()
    const thumb = thumbOf(wrapper, 'album')

    await thumb.trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()
    await nextTick()
    expect(mockedCreateToken).toHaveBeenCalledWith('album')
    expect(previewImg()?.getAttribute('src')).toBe('/api/files/stream?token=tok')
    wrapper.unmount()

    // 加载原图失败：保留已显示的缩略图
    imageLoadBehavior = 'error'
    const wrapper2 = await mountGrid()
    await thumbOf(wrapper2, 'photo.png').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()
    await nextTick()
    expect(previewImg()?.getAttribute('src')).toContain('blob:thumb-')
    wrapper2.unmount()
  })

  it('Esc 可关闭预览', async () => {
    vi.useFakeTimers()
    const wrapper = await mountGrid()
    await openDesktopPreview(wrapper)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(preview()).toBeNull()
    wrapper.unmount()
  })

  it('桌面端缩放：滚轮、加减按钮、百分比复位与范围限制；点击缩放按钮不关闭预览', async () => {
    vi.useFakeTimers()
    setWidth(1000)
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 700 })
    const wrapper = await mountGrid()
    await openDesktopPreview(wrapper)
    expect(zoomText()).toBe('100%')

    // 滚轮放大/缩小
    preview()!.dispatchEvent(
      new WheelEvent('wheel', {
        deltaY: -100,
        clientX: 500,
        clientY: 350,
        bubbles: true,
        cancelable: true,
      })
    )
    await nextTick()
    expect(transformScale()).toBe(1.1)
    preview()!.dispatchEvent(
      new WheelEvent('wheel', {
        deltaY: 100,
        clientX: 500,
        clientY: 350,
        bubbles: true,
        cancelable: true,
      })
    )
    await nextTick()
    expect(transformScale()).toBe(1)

    // 按钮放大、缩小
    const plus = document.body.querySelector('button[aria-label="放大"]')!
    const minus = document.body.querySelector('button[aria-label="缩小"]')!
    clickEl(plus)
    clickEl(plus)
    await nextTick()
    expect(transformScale()).toBe(1.5)
    expect(zoomText()).toBe('150%')
    expect(preview()).not.toBeNull()
    clickEl(minus)
    await nextTick()
    expect(transformScale()).toBe(1.25)

    // 点击百分比复位
    clickEl(document.body.querySelector('button[aria-label="重置缩放"]')!)
    await nextTick()
    expect(transformScale()).toBe(1)
    expect(zoomText()).toBe('100%')
    expect(preview()).not.toBeNull()

    // 最小 50%
    for (let i = 0; i < 8; i++) clickEl(minus)
    await nextTick()
    expect(transformScale()).toBe(0.5)
    expect((minus as HTMLButtonElement).disabled).toBe(true)

    // 最大 500%
    for (let i = 0; i < 30; i++) clickEl(plus)
    await nextTick()
    expect(transformScale()).toBe(5)
    expect((plus as HTMLButtonElement).disabled).toBe(true)
    expect(preview()).not.toBeNull()

    // 键盘 + / - 缩放
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '-' }))
    await nextTick()
    expect(transformScale()).toBe(4.75)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }))
    await nextTick()
    expect(transformScale()).toBe(1)
    wrapper.unmount()
  })

  it('桌面端放大后按住拖动平移，拖动结束的 click 不误关预览', async () => {
    vi.useFakeTimers()
    setWidth(1000)
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 700 })
    const wrapper = await mountGrid()
    await openDesktopPreview(wrapper)

    // 放大到 2 倍（图片自然尺寸未知时按视口视为内容，允许按放大后超出量平移）
    const plus = document.body.querySelector('button[aria-label="放大"]')!
    for (let i = 0; i < 4; i++) clickEl(plus)
    await nextTick()
    expect(transformScale()).toBe(2)

    const root = preview()!
    root.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, clientX: 400, clientY: 300, bubbles: true })
    )
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 450, clientY: 330 }))
    await nextTick()
    expect(previewImg()!.style.transform).toContain('translate(50px, 30px)')
    window.dispatchEvent(new MouseEvent('mouseup'))
    await nextTick()

    // 拖动后浏览器补发 click：不应关闭
    clickEl(root)
    await nextTick()
    expect(preview()).not.toBeNull()

    // 普通点击（未拖动）→ 关闭
    root.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, clientX: 400, clientY: 300, bubbles: true })
    )
    window.dispatchEvent(new MouseEvent('mouseup'))
    clickEl(root)
    await nextTick()
    expect(preview()).toBeNull()
    wrapper.unmount()
  })

  it('移动端：长按 0.5 秒弹出后松开不消失；补发的 click 不误开文件也不误关预览；点击全屏图片关闭', async () => {
    setWidth(390)
    vi.useFakeTimers()
    const wrapper = await mountGrid()
    const thumbEl = thumbOf(wrapper, 'album').element

    dispatchTouch(thumbEl, 'touchstart', [{ identifier: 1, clientX: 40, clientY: 40 }])
    await vi.advanceTimersByTimeAsync(499)
    await nextTick()
    expect(preview()).toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    await nextTick()
    expect(preview()).not.toBeNull()

    // 松开：预览保留，补发的 tile click 被抑制
    dispatchTouch(thumbEl, 'touchend')
    await nextTick()
    expect(preview()).not.toBeNull()
    await tile(wrapper, 'album').trigger('click')
    expect(wrapper.emitted('open')).toBeUndefined()
    expect(preview()).not.toBeNull()

    // 补发 click 抑制窗口（300ms）过后，点击全屏图片关闭
    await vi.advanceTimersByTimeAsync(350)
    clickEl(previewImg()!)
    await nextTick()
    expect(preview()).toBeNull()
    wrapper.unmount()
  })

  it('移动端：长按前滑动取消；预览出现后滑动不关闭且阻止默认行为；长按屏蔽右键菜单', async () => {
    setWidth(390)
    vi.useFakeTimers()
    const wrapper = await mountGrid()
    const thumb = thumbOf(wrapper, 'photo.png')
    const thumbEl = thumb.element

    const start = dispatchTouch(thumbEl, 'touchstart', [
      { identifier: 1, clientX: 40, clientY: 40 },
    ])
    expect(start.defaultPrevented).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    dispatchTouch(thumbEl, 'touchmove', [{ identifier: 1, clientX: 70, clientY: 40 }])
    await vi.advanceTimersByTimeAsync(1000)
    expect(preview()).toBeNull()

    // 重新长按触发预览
    dispatchTouch(thumbEl, 'touchstart', [{ identifier: 2, clientX: 40, clientY: 40 }])
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(preview()).not.toBeNull()
    // 预览已出现后滑动：不关闭，并阻止底层滚动
    const afterMove = dispatchTouch(thumbEl, 'touchmove', [
      { identifier: 2, clientX: 90, clientY: 40 },
    ])
    await nextTick()
    expect(preview()).not.toBeNull()
    expect(afterMove.defaultPrevented).toBe(true)
    dispatchTouch(thumbEl, 'touchend')
    await nextTick()
    expect(preview()).not.toBeNull()

    const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    thumbEl.dispatchEvent(ctx)
    expect(ctx.defaultPrevented).toBe(true)
    expect(wrapper.emitted('contextmenu')).toBeUndefined()

    await vi.advanceTimersByTimeAsync(400)
    clickEl(preview()!)
    await nextTick()
    expect(preview()).toBeNull()
    wrapper.unmount()
  })

  it('移动端：双指捏合放大/缩小，预览保持且不误关；单指拖动平移不关闭', async () => {
    setWidth(390)
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 844 })
    vi.useFakeTimers()
    const wrapper = await mountGrid()
    const thumbEl = thumbOf(wrapper, 'photo.png').element

    dispatchTouch(thumbEl, 'touchstart', [{ identifier: 1, clientX: 40, clientY: 40 }])
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(preview()).not.toBeNull()
    dispatchTouch(thumbEl, 'touchend')
    await vi.advanceTimersByTimeAsync(400)

    const root = preview()!
    // 双指从 100px 间距拉开到 200px → 2 倍
    dispatchTouch(root, 'touchstart', [
      { identifier: 11, clientX: 145, clientY: 422 },
      { identifier: 12, clientX: 245, clientY: 422 },
    ])
    dispatchTouch(root, 'touchmove', [
      { identifier: 11, clientX: 95, clientY: 422 },
      { identifier: 12, clientX: 295, clientY: 422 },
    ])
    await nextTick()
    expect(transformScale()).toBe(2)
    expect(zoomText()).toBe('200%')
    expect(preview()).not.toBeNull()
    dispatchTouch(root, 'touchend', [{ identifier: 11, clientX: 95, clientY: 422 }])
    dispatchTouch(root, 'touchend')
    await nextTick()

    // 捏合后的补发 click 不关闭
    clickEl(root)
    await nextTick()
    expect(preview()).not.toBeNull()

    // 双指间距缩小 → 缩小
    await vi.advanceTimersByTimeAsync(400)
    dispatchTouch(root, 'touchstart', [
      { identifier: 21, clientX: 95, clientY: 422 },
      { identifier: 22, clientX: 295, clientY: 422 },
    ])
    dispatchTouch(root, 'touchmove', [
      { identifier: 21, clientX: 145, clientY: 422 },
      { identifier: 22, clientX: 245, clientY: 422 },
    ])
    await nextTick()
    expect(transformScale()).toBe(1)
    dispatchTouch(root, 'touchend')
    await vi.advanceTimersByTimeAsync(400)

    // 放大后单指拖动平移
    const plus = document.body.querySelector('button[aria-label="放大"]')!
    for (let i = 0; i < 4; i++) clickEl(plus)
    await nextTick()
    dispatchTouch(root, 'touchstart', [{ identifier: 31, clientX: 200, clientY: 400 }])
    dispatchTouch(root, 'touchmove', [{ identifier: 31, clientX: 240, clientY: 430 }])
    await nextTick()
    expect(previewImg()!.style.transform).toContain('translate(40px, 30px)')
    dispatchTouch(root, 'touchend')
    await vi.advanceTimersByTimeAsync(400)

    // 点击缩放按钮不关闭也不触发平移
    clickEl(document.body.querySelector('button[aria-label="重置缩放"]')!)
    await nextTick()
    expect(transformScale()).toBe(1)
    expect(preview()).not.toBeNull()

    // 普通点击全屏图片关闭
    clickEl(previewImg()!)
    await nextTick()
    expect(preview()).toBeNull()
    wrapper.unmount()
  })

  it('桌面端右键缩略图仍冒泡到 tile 上下文菜单', async () => {
    const wrapper = await mountGrid()
    const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    thumbOf(wrapper, 'photo.png').element.dispatchEvent(ctx)
    expect(wrapper.emitted('contextmenu')).toHaveLength(1)
    wrapper.unmount()
  })

  it('暴露网格滚动位置读写（切换目录回顶 / 返回上级恢复）', async () => {
    const wrapper = await mountGrid()
    const vm = wrapper.vm as unknown as { getScrollTop(): number; setScrollTop(top: number): void }
    wrapper.element.scrollTop = 210
    expect(vm.getScrollTop()).toBe(210)
    vm.setScrollTop(15)
    expect(wrapper.element.scrollTop).toBe(15)
    vm.setScrollTop(-1)
    expect(vm.getScrollTop()).toBe(0)
    wrapper.unmount()
  })
})
