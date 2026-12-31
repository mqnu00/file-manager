import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, reactive } from 'vue'
import type { FileItem } from '@/types'
import { clearScrollPositions } from '@/utils/scrollMemory'

vi.mock('@/api/file', () => ({
  getFiles: vi.fn(),
  createFolder: vi.fn(),
  batchDeleteFiles: vi.fn(),
  renameFile: vi.fn(),
  getDirSize: vi.fn(),
  downloadFile: vi.fn(),
}))

const taskStoreMock = { init: vi.fn() }
vi.mock('@/stores/task', () => ({
  useTaskStore: () => taskStoreMock,
}))

const progressMock = {
  moveState: reactive({ visible: false, sourceNames: [] as string[], sourcePaths: [] as string[], targetPath: '' }),
  showBatchMoveDialog: vi.fn(),
  moveFile: vi.fn(),
}
vi.mock('@/composables/useFileProgress', () => ({
  useFileProgress: () => progressMock,
}))

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('element-plus')>()
  return {
    ...actual,
    ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
    ElMessageBox: { alert: vi.fn(), confirm: vi.fn() },
  }
})

import HomeView from './HomeView.vue'
import { getFiles, createFolder as createFolderApi, batchDeleteFiles } from '@/api/file'
import { useFileStore } from '@/stores/file'
import { ElMessage, ElMessageBox } from 'element-plus'
import { STORAGE_KEY_FILE_PATH, STORAGE_KEY_VIEW_MODE } from '@/constants'

const mockedGetFiles = vi.mocked(getFiles)
const mockedCreateFolder = vi.mocked(createFolderApi)
const mockedBatchDelete = vi.mocked(batchDeleteFiles)
const mockedConfirm = vi.mocked(ElMessageBox.confirm)

const fileA: FileItem = { name: 'a.txt', path: '/a.txt', isDirectory: false, size: 10, modified: '2026-01-01' }
const dirB: FileItem = { name: 'dirb', path: '/dirb', isDirectory: true, size: 0, modified: '2026-01-01' }

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  scrollState.tableTop = 0
  scrollState.gridTop = 0
  clearScrollPositions()
  // 清空存储：避免上个用例留下的路径记忆影响本次挂载
  sessionStorage.clear()
  localStorage.clear()
  mockedGetFiles.mockResolvedValue({ path: '', files: [fileA, dirB] })
  mockedCreateFolder.mockResolvedValue({ success: true })
  mockedBatchDelete.mockResolvedValue({ success: 1, failed: [] })
  mockedConfirm.mockResolvedValue('confirm')
})

// 列表/网格桩暴露滚动读写方法，记录父组件设置的滚动位置（初始模拟用户在列表中的滚动）
const scrollState = { tableTop: 0, gridTop: 0 }

const FileTableStub = defineComponent({
  name: 'FileTable',
  props: { files: { type: Array, default: () => [] } },
  setup(props, { expose }) {
    expose({
      tableRef: { toggleRowSelection: vi.fn(), clearSelection: vi.fn() },
      getScrollTop: () => scrollState.tableTop,
      setScrollTop: (top: number) => {
        scrollState.tableTop = top
      },
    })
    return () =>
      h(
        'div',
        { class: 'file-table-stub' },
        (props.files as FileItem[]).map((f) =>
          h('span', { key: f.path, class: 'file-row' }, f.name)
        )
      )
  },
})

const FileGridStub = defineComponent({
  name: 'FileGrid',
  props: {
    files: { type: Array, default: () => [] },
    selectedPaths: { type: Array, default: () => [] },
  },
  emits: ['open', 'contextmenu', 'selectionChange'],
  setup(props, { expose }) {
    expose({
      getScrollTop: () => scrollState.gridTop,
      setScrollTop: (top: number) => {
        scrollState.gridTop = top
      },
    })
    return () =>
      h(
        'div',
        { class: 'file-grid-stub' },
        (props.files as FileItem[]).map((f) =>
          h('span', { key: f.path, class: 'file-tile' }, f.name)
        )
      )
  },
})

const stubs = {
  Toolbar: {
    name: 'Toolbar',
    props: ['canGoUp'],
    template: '<div class="toolbar-stub"><slot name="extra" /></div>',
  },
  FileTable: FileTableStub,
  FileGrid: FileGridStub,
  CreateFolderDialog: {
    name: 'CreateFolderDialog',
    props: ['modelValue', 'folderName'],
    template: '<div v-if="modelValue" class="create-folder-stub" />',
  },
  MoveFileDialog: { name: 'MoveFileDialog', template: '<div />' },
  RenameDialog: { name: 'RenameDialog', template: '<div />' },
  ContextMenu: { name: 'ContextMenu', props: ['x', 'y', 'row'], template: '<div class="context-menu-stub" />' },
  TaskPanel: { name: 'TaskPanel', template: '<div />' },
}

async function mountView() {
  const wrapper = mount(HomeView, { global: { stubs } })
  await flushPromises()
  return wrapper
}

describe('HomeView.vue', () => {
  it('mount → getFiles 加载列表并渲染 FileTable', async () => {
    const wrapper = await mountView()
    expect(mockedGetFiles).toHaveBeenCalledWith('')
    expect(taskStoreMock.init).toHaveBeenCalled()
    const rows = wrapper.findAll('.file-row')
    // useFileSort 默认文件夹优先
    expect(rows.map((r) => r.text())).toEqual(['dirb', 'a.txt'])
  })

  it('getFiles 失败 → 提示加载失败', async () => {
    mockedGetFiles.mockRejectedValue(new Error('network'))
    await mountView()
    expect(ElMessage.error).toHaveBeenCalledWith('加载失败')
  })

  it('新建文件夹 → createFolder 调用并刷新列表', async () => {
    const wrapper = await mountView()
    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('create-folder')
    await flushPromises()
    expect(wrapper.find('.create-folder-stub').exists()).toBe(true)

    const dialog = wrapper.getComponent({ name: 'CreateFolderDialog' })
    dialog.vm.$emit('update:folder-name', 'newdir')
    dialog.vm.$emit('confirm')
    await flushPromises()

    expect(mockedCreateFolder).toHaveBeenCalledWith('', 'newdir')
    expect(ElMessage.success).toHaveBeenCalledWith('创建成功')
    // mount 1 次 + 创建后刷新 1 次
    expect(mockedGetFiles).toHaveBeenCalledTimes(2)
  })

  it('选中删除：确认后 batchDeleteFiles 调用并清空选中', async () => {
    const wrapper = await mountView()
    const fileStore = useFileStore()
    fileStore.setSelectedFiles(['/a.txt'])

    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('batch-delete')
    await flushPromises()

    expect(mockedConfirm).toHaveBeenCalled()
    expect(mockedBatchDelete).toHaveBeenCalledWith(['/a.txt'])
    expect(ElMessage.success).toHaveBeenCalledWith('成功删除 1 个文件/文件夹')
    expect(fileStore.selectedFiles).toEqual([])
    expect(mockedGetFiles).toHaveBeenCalledTimes(2)
  })

  it('选中删除：取消后不调用 batchDeleteFiles', async () => {
    mockedConfirm.mockRejectedValue(new Error('cancel'))
    const wrapper = await mountView()
    const fileStore = useFileStore()
    fileStore.setSelectedFiles(['/a.txt'])

    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('batch-delete')
    await flushPromises()
    expect(mockedBatchDelete).not.toHaveBeenCalled()
  })

  it('未选中删除 → 提示请先选择文件', async () => {
    const wrapper = await mountView()
    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('batch-delete')
    await flushPromises()
    expect(ElMessage.warning).toHaveBeenCalledWith('请先选择文件')
    expect(mockedConfirm).not.toHaveBeenCalled()
  })

  it('行右键 → 打开 ContextMenu', async () => {
    const wrapper = await mountView()
    expect(wrapper.find('.context-menu-stub').exists()).toBe(false)
    const fakeEvent = { preventDefault: vi.fn(), stopPropagation: vi.fn(), clientX: 100, clientY: 100 }
    await wrapper.getComponent({ name: 'FileTable' }).vm.$emit('contextmenu', fakeEvent, fileA)
    await flushPromises()
    expect(fakeEvent.preventDefault).toHaveBeenCalled()
    expect(wrapper.find('.context-menu-stub').exists()).toBe(true)
  })

  it('双击打开文件夹 → navigateInto 重新加载对应路径', async () => {
    const wrapper = await mountView()
    mockedGetFiles.mockClear()
    mockedGetFiles.mockResolvedValue({ path: 'dirb', files: [] })
    await wrapper.getComponent({ name: 'FileTable' }).vm.$emit('open', 'dirb')
    await flushPromises()
    expect(mockedGetFiles).toHaveBeenCalledWith('dirb')
  })

  it('离开页面 unmount → 清空选中状态，避免残留', async () => {
    const wrapper = await mountView()
    const fileStore = useFileStore()
    fileStore.setSelectedFiles(['/a.txt'])
    expect(fileStore.selectedFiles).toEqual(['/a.txt'])

    wrapper.unmount()

    expect(fileStore.selectedFiles).toEqual([])
  })

  it('返回主页：离开时写入记忆，重新挂载恢复进入其他页面前的路径', async () => {
    // 模拟后端原样返回请求路径
    mockedGetFiles.mockImplementation(async (p: string) => ({ path: p, files: [] }))
    const first = await mountView()
    // 进入子目录 dirb（等价用户停留在该目录）
    await first.getComponent({ name: 'FileTable' }).vm.$emit('open', 'dirb')
    await flushPromises()
    // 卸载（进入设置页）时写入当前路径到 sessionStorage
    first.unmount()

    expect(sessionStorage.getItem(STORAGE_KEY_FILE_PATH)).toBe('dirb')
    // 从设置页返回 → HomeView 重新挂载，应恢复 dirb 而非回到根目录
    mockedGetFiles.mockClear()
    await mountView()
    expect(mockedGetFiles).toHaveBeenCalledWith('dirb')
    // 记忆用后即焚：读取后清空，后续刷新/再挂载不再恢复
    expect(sessionStorage.getItem(STORAGE_KEY_FILE_PATH)).toBeNull()
  })

  it('返回主页：无记忆残留（直接刷新场景）→ 从根目录开始', async () => {
    // 无任何记忆：等效于用户在主页直接刷新（onBeforeUnmount 未执行，无写入）
    await mountView()
    expect(mockedGetFiles).toHaveBeenCalledWith('')
  })

  it('返回主页：记忆路径已失效 → 回退根目录并消费记忆', async () => {
    sessionStorage.setItem(STORAGE_KEY_FILE_PATH, 'gone')
    mockedGetFiles.mockRejectedValueOnce(new Error('路径不存在'))
    const wrapper = await mountView()
    // 第一次带记忆路径失败 → 回退根目录（第二次调用，成功返回 path:''）
    expect(mockedGetFiles).toHaveBeenNthCalledWith(1, 'gone')
    expect(mockedGetFiles).toHaveBeenNthCalledWith(2, '')
    // 记忆已消费
    expect(sessionStorage.getItem(STORAGE_KEY_FILE_PATH)).toBeNull()
  })

  it('默认以信息列表渲染；切换为超大图标后渲染 FileGrid、持久化并清空选中', async () => {
    const wrapper = await mountView()
    expect(wrapper.findComponent({ name: 'FileTable' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'FileGrid' }).exists()).toBe(false)

    const fileStore = useFileStore()
    fileStore.setSelectedFiles(['/a.txt'])
    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('update:view-mode', 'grid')
    await flushPromises()

    expect(wrapper.findComponent({ name: 'FileTable' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'FileGrid' }).exists()).toBe(true)
    expect(localStorage.getItem(STORAGE_KEY_VIEW_MODE)).toBe('grid')
    expect(fileStore.selectedFiles).toEqual([])
  })

  it('启动时读取 localStorage 的布局选择（grid → 直接渲染 FileGrid）', async () => {
    localStorage.setItem(STORAGE_KEY_VIEW_MODE, 'grid')
    const wrapper = await mountView()
    expect(wrapper.findComponent({ name: 'FileGrid' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'FileTable' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'FileGrid' }).props('files')).toHaveLength(2)
  })

  it('非法布局值回退为列表视图', async () => {
    localStorage.setItem(STORAGE_KEY_VIEW_MODE, 'gallery')
    const wrapper = await mountView()
    expect(wrapper.findComponent({ name: 'FileTable' }).exists()).toBe(true)
  })

  it('网格视图下删除选中项后 store 同步更新', async () => {
    localStorage.setItem(STORAGE_KEY_VIEW_MODE, 'grid')
    const wrapper = await mountView()
    const fileStore = useFileStore()
    fileStore.setSelectedFiles(['/a.txt', '/dirb'])
    await flushPromises()

    const tag = wrapper.findAll('.el-tag').find((t) => t.text().includes('a.txt'))
    expect(tag).toBeTruthy()
    await tag!.find('.el-tag__close').trigger('click')
    await flushPromises()

    expect(fileStore.selectedFiles).toEqual(['/dirb'])
  })

  it('进入子目录回顶部，点「上一级」回到父目录并恢复离开时的滚动位置', async () => {
    mockedGetFiles.mockImplementation(async (p: string) => ({
      path: p,
      files: p === 'dirb' ? [fileA] : [dirB],
    }))
    const wrapper = await mountView()

    // 目录 A（根）中滚动到 240，然后进入目录 B
    scrollState.tableTop = 240
    await wrapper.getComponent({ name: 'FileTable' }).vm.$emit('open', 'dirb')
    await flushPromises()
    expect(mockedGetFiles).toHaveBeenLastCalledWith('dirb')
    expect(scrollState.tableTop).toBe(0)
    // 有上级目录时「上一级」可用
    expect(wrapper.getComponent({ name: 'Toolbar' }).props('canGoUp')).toBe(true)

    // 在目录 B 滚动到 80，再点「上一级」回到 A
    scrollState.tableTop = 80
    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('go-up')
    await flushPromises()
    expect(mockedGetFiles).toHaveBeenLastCalledWith('')
    expect(scrollState.tableTop).toBe(240)
    expect(wrapper.getComponent({ name: 'Toolbar' }).props('canGoUp')).toBe(false)
  })

  it('根目录点「上一级」不触发导航', async () => {
    const wrapper = await mountView()
    mockedGetFiles.mockClear()
    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('go-up')
    await flushPromises()
    expect(mockedGetFiles).not.toHaveBeenCalled()
  })

  it('同目录刷新（refresh）保持当前滚动位置', async () => {
    const wrapper = await mountView()
    scrollState.tableTop = 120
    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('refresh')
    await flushPromises()
    expect(mockedGetFiles).toHaveBeenCalledTimes(2)
    expect(scrollState.tableTop).toBe(120)
  })

  it('面包屑返回上级同样恢复该目录的滚动位置', async () => {
    mockedGetFiles.mockImplementation(async (p: string) => ({
      path: p,
      files: p === 'dirb' ? [fileA] : [dirB],
    }))
    const wrapper = await mountView()
    scrollState.tableTop = 300
    await wrapper.getComponent({ name: 'FileTable' }).vm.$emit('open', 'dirb')
    await flushPromises()
    expect(scrollState.tableTop).toBe(0)

    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('navigate', -1)
    await flushPromises()
    expect(scrollState.tableTop).toBe(300)
  })

  it('网格视图下同样：进入子目录回顶部、返回上级恢复滚动位置', async () => {
    localStorage.setItem(STORAGE_KEY_VIEW_MODE, 'grid')
    mockedGetFiles.mockImplementation(async (p: string) => ({
      path: p,
      files: p === 'dirb' ? [fileA] : [dirB],
    }))
    const wrapper = await mountView()

    scrollState.gridTop = 150
    await wrapper.getComponent({ name: 'FileGrid' }).vm.$emit('open', 'dirb')
    await flushPromises()
    expect(scrollState.gridTop).toBe(0)

    scrollState.gridTop = 30
    await wrapper.getComponent({ name: 'Toolbar' }).vm.$emit('go-up')
    await flushPromises()
    expect(scrollState.gridTop).toBe(150)
  })

  it('离开主页再返回（如查看图片后返回）：恢复原目录与离开时的滚动位置', async () => {
    mockedGetFiles.mockImplementation(async (p: string) => ({
      path: p,
      files: p === 'dirb' ? [fileA] : [dirB],
    }))
    const first = await mountView()
    scrollState.tableTop = 260
    await first.getComponent({ name: 'FileTable' }).vm.$emit('open', 'dirb')
    await flushPromises()
    scrollState.tableTop = 70
    first.unmount()
    expect(sessionStorage.getItem(STORAGE_KEY_FILE_PATH)).toBe('dirb')

    await mountView()
    expect(mockedGetFiles).toHaveBeenLastCalledWith('dirb')
    expect(scrollState.tableTop).toBe(70)
  })

  it('快速连续切换目录时，过期请求的响应不会覆盖新目录', async () => {
    let resolveOld!: (v: { path: string; files: FileItem[] }) => void
    let resolveNew!: (v: { path: string; files: FileItem[] }) => void
    type Resp = { path: string; files: FileItem[] }
    mockedGetFiles.mockResolvedValueOnce({ path: '', files: [dirB] })
    mockedGetFiles.mockImplementationOnce(
      () =>
        new Promise<Resp>((resolve) => {
          resolveOld = resolve
        })
    )
    mockedGetFiles.mockImplementationOnce(
      () =>
        new Promise<Resp>((resolve) => {
          resolveNew = resolve
        })
    )
    const wrapper = await mountView()
    const table = wrapper.getComponent({ name: 'FileTable' })
    const store = useFileStore()

    await table.vm.$emit('open', 'a')
    await table.vm.$emit('open', 'b')
    resolveNew({ path: 'b', files: [] })
    await flushPromises()
    expect(store.currentPath).toBe('b')

    // 先发出的旧请求后返回：必须被丢弃，不覆盖新目录与列表
    resolveOld({ path: 'a', files: [fileA] })
    await flushPromises()
    expect(store.currentPath).toBe('b')
    expect(store.files).toEqual([])
  })
})
