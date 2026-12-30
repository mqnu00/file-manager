import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import FileGrid from './FileGrid.vue'
import { getFileOpenApi } from '@/platform/fileOpen'
import { clearThumbnailCache } from '@/utils/thumbnail'
import type { FileItem } from '@/types'

vi.mock('@/api/file', () => ({
  getThumbnail: vi.fn(),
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

beforeEach(() => {
  vi.clearAllMocks()
  clearThumbnailCache()
  objectUrlSeq = 0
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
