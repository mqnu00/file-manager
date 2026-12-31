import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import FileTable from './FileTable.vue'
import { getFileOpenApi } from '@/platform/fileOpen'
import type { FileItem } from '@/types'

const baseFiles: FileItem[] = [
  { name: 'docs', path: 'docs', isDirectory: true, size: 4096, modified: '2026-08-01T00:00:00Z' },
  {
    name: 'a.txt',
    path: 'a.txt',
    isDirectory: false,
    size: 2048,
    modified: '2026-08-01T00:00:00Z',
  },
]

async function mountTable(files: FileItem[] = baseFiles) {
  const wrapper = mount(FileTable, {
    props: {
      files,
      loading: false,
      dirSizeCache: {},
      dirSizeLoading: {},
      dirSizeTimeout: {},
    },
  })
  // el-table 的 store 初始化是异步的，等待两轮 nextTick 确保 body 行渲染
  await nextTick()
  await nextTick()
  return wrapper
}

describe('FileTable.vue', () => {
  // 清理平台注册表，避免用例间/跨文件污染
  beforeEach(() => {
    const api = getFileOpenApi()
    for (const h of api.list()) api.unregister(h.id)
  })
  it('渲染文件与文件夹名称', async () => {
    const wrapper = await mountTable()
    expect(wrapper.text()).toContain('docs')
    expect(wrapper.text()).toContain('a.txt')
  })

  it('文件大小格式化显示', async () => {
    const wrapper = await mountTable()
    expect(wrapper.text()).toContain('2.00 KB')
  })

  it('点击文件夹名触发 open 事件', async () => {
    const wrapper = await mountTable()
    const folderName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'docs')
    await folderName!.trigger('click')
    expect(wrapper.emitted('open')?.[0]).toEqual(['docs'])
  })

  it('点击文件名不触发 open 事件', async () => {
    const wrapper = await mountTable()
    const fileName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'a.txt')
    await fileName!.trigger('click')
    expect(wrapper.emitted('open')).toBeUndefined()
  })

  it('右键行触发 contextmenu 事件（阻止默认行为）', async () => {
    const wrapper = await mountTable()
    const row = wrapper.find('.el-table__row')
    const preventDefault = vi.fn()
    await row.trigger('contextmenu', { preventDefault })
    expect(preventDefault).toHaveBeenCalled()
    expect(wrapper.emitted('contextmenu')).toHaveLength(1)
  })

  it('broken 文件渲染失效标记', async () => {
    const wrapper = await mountTable([
      {
        name: 'link',
        path: 'link',
        isDirectory: false,
        size: 0,
        modified: '',
        broken: true,
      },
    ])
    expect(wrapper.text()).toContain('符号链接，目标不存在')
  })

  it('点击文件夹大小"计算"按钮触发 load-dir-size', async () => {
    const wrapper = await mountTable()
    const calcBtn = wrapper.findAll('button').find((b) => b.text().includes('计算'))
    expect(calcBtn).toBeTruthy()
    await calcBtn!.trigger('click')
    expect(wrapper.emitted('load-dir-size')?.[0]).toEqual(['docs'])
  })

  it('文件打开 handler：注册后文件打 is-openable 标记，点击分发 open 调用', async () => {
    const open = vi.fn()
    getFileOpenApi().register({
      id: 'test-viewer',
      canOpen: (f: FileItem) => !f.isDirectory && f.name.endsWith('.txt'),
      open,
    })
    const wrapper = await mountTable()
    const fileName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'a.txt')
    expect(fileName!.classes()).toContain('is-openable')
    // 文件夹不受 handler 影响（is-openable 且仍走 open 事件）
    const folderName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'docs')
    expect(folderName!.classes()).not.toContain('is-openable')
    await fileName!.trigger('click')
    expect(open).toHaveBeenCalledTimes(1)
    expect(open.mock.calls[0][0]).toMatchObject({ name: 'a.txt', path: 'a.txt' })
    expect(wrapper.emitted('open')).toBeUndefined()
  })

  it('文件打开 handler：canOpen 未命中时不打标、点击无副作用', async () => {
    const open = vi.fn()
    getFileOpenApi().register({
      id: 'md-viewer',
      canOpen: (f: FileItem) => f.name.endsWith('.md'),
      open,
    })
    const wrapper = await mountTable()
    const fileName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'a.txt')
    expect(fileName!.classes()).not.toContain('is-openable')
    await fileName!.trigger('click')
    expect(open).not.toHaveBeenCalled()
    expect(wrapper.emitted('open')).toBeUndefined()
  })

  it('文件打开 handler：注册表变更后 is-openable 标记自动重算（注销后消失）', async () => {
    const api = getFileOpenApi()
    const open = vi.fn()
    const unregister = api.register({
      id: 'test-viewer',
      canOpen: (f: FileItem) => !f.isDirectory && f.name.endsWith('.txt'),
      open,
    })
    const wrapper = await mountTable()
    let fileName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'a.txt')
    expect(fileName!.classes()).toContain('is-openable')

    unregister()
    await nextTick()
    fileName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'a.txt')
    expect(fileName!.classes()).not.toContain('is-openable')
    await fileName!.trigger('click')
    expect(open).not.toHaveBeenCalled()
  })

  it('broken 文件不可打开（无 is-openable 标记、点击无副作用）', async () => {
    const open = vi.fn()
    getFileOpenApi().register({ id: 'all', canOpen: () => true, open })
    const broken: FileItem = {
      name: 'link',
      path: 'link',
      isDirectory: false,
      size: 0,
      modified: '',
      broken: true,
    }
    const wrapper = await mountTable([broken])
    const fileName = wrapper.find('.file-name-text')
    expect(fileName.classes()).not.toContain('is-openable')
    await fileName.trigger('click')
    expect(open).not.toHaveBeenCalled()
  })

  it('handler.isOpenable 与 canOpen 分离：无映射但可打开的文件不标蓝、点击可触发 open', async () => {
    const open = vi.fn()
    const handlerFile: FileItem = {
      name: 'data.xyz',
      path: 'data.xyz',
      isDirectory: false,
      size: 100,
      modified: '',
    }
    getFileOpenApi().register({
      id: 'default-viewer',
      canOpen: (f: FileItem) => !f.isDirectory,
      isOpenable: (f: FileItem) => f.name.endsWith('.txt'), // 只标记 .txt
      open,
    })
    const files: FileItem[] = [
      { name: 'a.txt', path: 'a.txt', isDirectory: false, size: 10, modified: '' },
      handlerFile,
    ]
    const wrapper = await mountTable(files)
    const txtFile = wrapper.findAll('.file-name-text').find((w) => w.text() === 'a.txt')
    const xyzFile = wrapper.findAll('.file-name-text').find((w) => w.text() === 'data.xyz')
    // .txt 有标记
    expect(txtFile!.classes()).toContain('is-openable')
    // .xyz 无标记（isOpenable 返回 false）
    expect(xyzFile!.classes()).not.toContain('is-openable')
    // 但 .xyz 点击仍触发 open（canOpen 返回 true）
    await xyzFile!.trigger('click')
    expect(open).toHaveBeenCalledTimes(1)
    expect(open.mock.calls[0][0]).toMatchObject({ name: 'data.xyz' })
  })

  it('handler 无 isOpenable 时回退到 canOpen 判定标记', async () => {
    const open = vi.fn()
    getFileOpenApi().register({
      id: 'simple',
      canOpen: (f: FileItem) => f.name.endsWith('.txt'),
      open,
    })
    const wrapper = await mountTable()
    const fileName = wrapper.findAll('.file-name-text').find((w) => w.text() === 'a.txt')
    expect(fileName!.classes()).toContain('is-openable')
  })

  it('桌面端暴露滚动位置读写（读写 el-table 内部滚动容器）', async () => {
    const wrapper = await mountTable()
    const vm = wrapper.vm as unknown as { getScrollTop(): number; setScrollTop(top: number): void }
    const wrap = wrapper.find('.el-table__body-wrapper .el-scrollbar__wrap').element as HTMLElement
    wrap.scrollTop = 180
    expect(vm.getScrollTop()).toBe(180)
    vm.setScrollTop(40)
    expect(wrap.scrollTop).toBe(40)
    expect(vm.getScrollTop()).toBe(40)
    // 负数按 0 处理
    vm.setScrollTop(-5)
    expect(vm.getScrollTop()).toBe(0)
  })
})

describe('FileTable.vue 移动端', () => {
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

  it('窄屏渲染移动端卡片列表，不渲染桌面表格', async () => {
    setWidth(390)
    const wrapper = await mountTable()
    expect(wrapper.find('.mobile-file-list').exists()).toBe(true)
    expect(wrapper.find('.el-table').exists()).toBe(false)
    expect(wrapper.findAll('.mobile-file-row')).toHaveLength(2)
    expect(wrapper.text()).toContain('docs')
    expect(wrapper.text()).toContain('a.txt')
    expect(wrapper.text()).toContain('2.00 KB')
  })

  it('移动端点击文件夹主区域触发 open', async () => {
    setWidth(390)
    const wrapper = await mountTable()
    const main = wrapper.findAll('.mobile-file-main')[0]
    await main.trigger('click')
    expect(wrapper.emitted('open')?.[0]).toEqual(['docs'])
  })

  it('移动端复选框勾选/取消触发 selectionChange', async () => {
    setWidth(390)
    const wrapper = await mountTable()
    const checkbox = wrapper.findAll('.mobile-file-row input[type="checkbox"]')[1]
    await checkbox.setValue(true)
    expect(wrapper.emitted('selectionChange')?.[0]).toEqual([['a.txt']])
    await checkbox.setValue(false)
    expect(wrapper.emitted('selectionChange')?.[1]).toEqual([[]])
  })

  it('移动端点击更多按钮触发 contextmenu 事件并携带行数据', async () => {
    setWidth(390)
    const wrapper = await mountTable()
    await wrapper.findAll('.mobile-file-more')[1].trigger('click')
    const emitted = wrapper.emitted('contextmenu')
    expect(emitted).toHaveLength(1)
    expect(emitted?.[0]?.[1]).toMatchObject({ path: 'a.txt' })
  })

  it('移动端点击文件夹「计算」触发 load-dir-size', async () => {
    setWidth(390)
    const wrapper = await mountTable()
    const calcBtn = wrapper
      .findAll('.mobile-file-row button')
      .find((b) => b.text().includes('计算'))
    expect(calcBtn).toBeTruthy()
    await calcBtn!.trigger('click')
    expect(wrapper.emitted('load-dir-size')?.[0]).toEqual(['docs'])
  })

  it('宽屏仍渲染桌面表格', async () => {
    setWidth(1024)
    const wrapper = await mountTable()
    expect(wrapper.find('.el-table').exists()).toBe(true)
    expect(wrapper.find('.mobile-file-list').exists()).toBe(false)
  })

  it('移动端暴露滚动位置读写（读写根容器）', async () => {
    setWidth(390)
    const wrapper = await mountTable()
    const vm = wrapper.vm as unknown as { getScrollTop(): number; setScrollTop(top: number): void }
    wrapper.element.scrollTop = 150
    expect(vm.getScrollTop()).toBe(150)
    vm.setScrollTop(20)
    expect(wrapper.element.scrollTop).toBe(20)
  })
})
