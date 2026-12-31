<template>
  <div class="file-manager">
    <div>
      <Toolbar
        ref="toolbarRef"
        :breadcrumb-parts="breadcrumbParts"
        :sort-by="sortBy"
        :sort-order="sortOrder"
        :selected-count="fileStore.selectedFiles.length"
        :is-single-file-selected="fileStore.isSingleFileSelected"
        :selected-has-folder="selectedHasFolder"
        :bulk-actions="bulkActionViews"
        :search-query="searchQuery"
        :match-count="matchCount"
        :view-mode="viewMode"
        :can-go-up="!!fileStore.currentPath"
        @navigate="navigateTo"
        @go-up="navigateUp"
        @sort-change="handleSortChange"
        @toggle-sort="toggleSortOrder"
        @create-folder="showCreateFolderDialog"
        @create-file="showCreateFileDialog"
        @refresh="refresh"
        @update:search-query="searchQuery = $event"
        @batch-delete="handleBatchDelete"
        @batch-move="handleBatchMove"
        @batch-download="handleBatchDownload"
        @batch-rename="showRenameDialogFromSelection"
        @cancel-selection="handleCancelSelection"
        @update:view-mode="handleViewModeChange"
      >
        <template #extra>
          <template v-for="item in fileStore.selectedFileInfos" :key="item">
            <el-tooltip placement="top" :show-after="300">
              <template #content>
                <div style="line-height: 1.8">
                  <div><strong>名称：</strong>{{ item.name }}</div>
                  <div><strong>路径：</strong>{{ item.path }}</div>
                  <div><strong>类型：</strong>{{ item.isDirectory ? '文件夹' : '文件' }}</div>
                  <div v-if="!item.isDirectory">
                    <strong>大小：</strong>{{ formatSize(item.size) }}
                  </div>
                  <div><strong>修改时间：</strong>{{ formatTime(item.modified) }}</div>
                  <div v-if="item.broken">
                    <strong>状态：</strong><span style="color: #f56c6c">符号链接，目标不存在</span>
                  </div>
                </div>
              </template>
              <el-tag
                style="margin-right: 4px; margin-bottom: 4px"
                :type="item.isDirectory ? 'primary' : 'info'"
                size="small"
                effect="plain"
                closable
                @close="removeSelectedFile(item)"
              >
                {{ item.name }} {{ item.isDirectory ? '(文件夹)' : '' }}
              </el-tag>
            </el-tooltip>
          </template>
        </template>
      </Toolbar>
    </div>

    <FileTable
      v-if="viewMode === 'list'"
      ref="fileTableRef"
      :files="searchQuery ? filteredFiles : fileStore.files"
      :loading="fileStore.loading"
      :dir-size-cache="dirSizeCache"
      :dir-size-loading="dirSizeLoading"
      :dir-size-timeout="dirSizeTimeout"
      :search-query="searchQuery"
      @open="navigateInto"
      @contextmenu="onRowContextmenu"
      @selection-change="handleSelectionChange"
      @load-dir-size="handleLoadDirSize"
    />
    <FileGrid
      v-else
      ref="fileGridRef"
      :files="searchQuery ? filteredFiles : fileStore.files"
      :loading="fileStore.loading"
      :search-query="searchQuery"
      :selected-paths="fileStore.selectedFiles"
      @open="navigateInto"
      @contextmenu="onRowContextmenu"
      @selection-change="handleSelectionChange"
    />

    <!-- 新建文件夹对话框 -->
    <CreateFolderDialog
      :model-value="createFolderVisible"
      :folder-name="newFolderName"
      @update:model-value="createFolderVisible = $event"
      @update:folder-name="newFolderName = $event"
      @confirm="createFolder"
    />

    <!-- 新增文件对话框 -->
    <CreateFileDialog
      :model-value="createFileVisible"
      :file-name="newFileName"
      @update:model-value="createFileVisible = $event"
      @update:file-name="newFileName = $event"
      @confirm="createFile"
    />

    <!-- 移动文件对话框 -->
    <MoveFileDialog
      :model-value="progress.moveState.visible"
      :source-names="progress.moveState.sourceNames"
      :target-path="progress.moveState.targetPath"
      @update:model-value="progress.moveState.visible = $event"
      @update:target-path="progress.moveState.targetPath = $event"
      @confirm="() => progress.moveFile(makeConditionalRefresh(progress.moveState.sourcePaths))"
    />

    <!-- 重命名对话框 -->
    <RenameDialog
      :model-value="renameVisible"
      :new-name="renameNewName"
      @update:model-value="renameVisible = $event"
      @update:new-name="renameNewName = $event"
      @confirm="handleRename"
    />

    <ContextMenu
      v-if="contextMenuVisible"
      :x="contextMenuX"
      :y="contextMenuY"
      :row="contextMenuRow"
      @create-folder="showCreateFolderDialog"
      @refresh="refresh"
      @rename="showRenameDialogFromContextMenu"
    />

    <TaskPanel />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, onUnmounted, nextTick } from 'vue'
import { useFileStore } from '@/stores/file'
import {
  getFiles,
  createFolder as createFolderApi,
  createFile as createFileApi,
  batchDeleteFiles,
  renameFile,
  getDirSize,
  downloadFile,
} from '@/api/file'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFileProgress } from '@/composables/useFileProgress'
import { useFileSort } from '@/composables/useFileSort'
import { useFileSearch } from '@/composables/useFileSearch'
import { useTaskStore } from '@/stores/task'
import { formatSize, formatTime } from '@/utils/format'
import { useContextMenu } from '@/composables/useContextMenu'
import Toolbar from '../components/Toolbar.vue'
import FileTable from '../components/FileTable.vue'
import FileGrid from '../components/FileGrid.vue'
import CreateFolderDialog from '../components/dialogs/CreateFolderDialog.vue'
import CreateFileDialog from '../components/dialogs/CreateFileDialog.vue'
import MoveFileDialog from '../components/dialogs/MoveFileDialog.vue'
import RenameDialog from '../components/dialogs/RenameDialog.vue'
import ContextMenu from '../components/ContextMenu.vue'
import TaskPanel from '../components/TaskPanel.vue'
import { FileItem, type FileViewMode } from '@/types/index.ts'
import { STORAGE_KEY_FILE_PATH, STORAGE_KEY_VIEW_MODE } from '@/constants'
import { getScrollPosition, saveScrollPosition } from '@/utils/scrollMemory'
import { useBulkActions, type BulkActionView } from '@/pluginActions'

const fileStore = useFileStore()
const progress = useFileProgress()
const taskStore = useTaskStore()

const fileSort = useFileSort(
  () => fileStore.files,
  (files) => fileStore.setFiles(files)
)
const { sortBy, sortOrder, handleSortChange, toggleSortOrder, sortFiles } = fileSort

// 文件搜索功能
const fileSearch = useFileSearch(() => fileStore.files)
const { searchQuery, filteredFiles, matchCount } = fileSearch

// 插件注册的批量操作：可见性 + 点击上下文在此闭包捕获（点击时刻快照）
const { actions: registeredBulkActions } = useBulkActions()
const selectedHasFolder = computed(() => fileStore.selectedFileInfos.some((i) => i.isDirectory))
const bulkActionViews = computed<BulkActionView[]>(() =>
  registeredBulkActions.value.map((action) => ({
    id: action.id,
    label: action.label,
    visible: action.visible,
    onClick: () =>
      action.run({
        selected: fileStore.selectedFiles.slice(),
        infos: fileStore.selectedFileInfos,
        currentPath: fileStore.currentPath,
      }),
  }))
)

const contextMenu = useContextMenu()
const {
  contextMenuVisible,
  contextMenuX,
  contextMenuY,
  contextMenuRow,
  onRowContextmenu,
  closeContextMenu,
} = contextMenu

// FileTable / FileGrid ref（用于读写列表滚动位置）
const fileTableRef = ref<InstanceType<typeof FileTable>>()
const fileGridRef = ref<InstanceType<typeof FileGrid>>()

// Toolbar ref
const toolbarRef = ref<InstanceType<typeof Toolbar>>()

// 文件显示布局：信息列表 / 超大图标（缩略图网格），持久化到 localStorage
const loadViewMode = (): FileViewMode => {
  try {
    return localStorage.getItem(STORAGE_KEY_VIEW_MODE) === 'grid' ? 'grid' : 'list'
  } catch {
    return 'list'
  }
}
const viewMode = ref<FileViewMode>(loadViewMode())

// 移除选中的文件（列表视图需同步 el-table 勾选；网格视图选中状态由 store 驱动）
function removeSelectedFile(file: FileItem) {
  if (viewMode.value === 'list') {
    fileTableRef.value?.tableRef?.toggleRowSelection(
      fileStore.files.find((f) => f.path === file.path),
      false
    )
  } else {
    fileStore.setSelectedFiles(fileStore.selectedFiles.filter((p) => p !== file.path))
  }
}

// 新建文件夹对话框
const createFolderVisible = ref(false)
const newFolderName = ref('')

// 新增文件对话框
const createFileVisible = ref(false)
const newFileName = ref('')

// 文件夹大小计算
const dirSizeCache = ref<Record<string, number>>({})
const dirSizeLoading = ref<Record<string, boolean>>({})
const dirSizeTimeout = ref<Record<string, boolean>>({})

const handleLoadDirSize = async (path: string) => {
  dirSizeLoading.value[path] = true
  try {
    const { size } = await getDirSize(path)
    dirSizeCache.value[path] = size
  } catch (e: any) {
    if (e.code === 'ECONNABORTED') {
      dirSizeTimeout.value[path] = true
    } else {
      ElMessage.error(e.response?.data?.message || '计算大小失败')
    }
  } finally {
    dirSizeLoading.value[path] = false
  }
}

const breadcrumbParts = computed(() => {
  const path = fileStore.currentPath
  if (!path) return ['']
  return path.split('/').filter((p) => p !== '')
})

const navigateTo = (index: number) => {
  if (index === -1) {
    loadFiles('')
    return
  }
  const parts = breadcrumbParts.value
  const newPath = parts.slice(0, index + 1).join('/')
  loadFiles(newPath)
}

/** 规范化目录路径：去掉首尾斜杠（根目录为空串） */
const normalizeDirPath = (path: string): string => path.replace(/^\/+|\/+$/g, '')

/** 当前列表的纵向滚动位置（列表/网格、桌面/窄屏由子组件区分） */
const getListScrollTop = (): number => {
  if (viewMode.value === 'grid') return fileGridRef.value?.getScrollTop?.() ?? 0
  return fileTableRef.value?.getScrollTop?.() ?? 0
}

/** 设置当前列表的纵向滚动位置 */
const setListScrollTop = (top: number): void => {
  const value = Math.max(0, top)
  if (viewMode.value === 'grid') fileGridRef.value?.setScrollTop?.(value)
  else fileTableRef.value?.setScrollTop?.(value)
}

/** target 是否为 from 的上级目录（含根目录）；用于区分「返回上级」与「进入子目录」 */
const isParentPath = (target: string, from: string): boolean => {
  if (!from) return false
  if (!target) return true
  return from.startsWith(target + '/')
}

/** 当前已渲染的目录（null 表示尚未加载），用于判断导航方向并记录离开目录时的滚动位置 */
let renderedPath: string | null = null
/** 导航请求序号：快速连续切换目录时丢弃过期响应，避免旧目录数据/滚动覆盖新目录 */
let loadSeq = 0

const loadFiles = async (path: string = '', options: { restoreScroll?: boolean } = {}) => {
  const seq = ++loadSeq
  const targetPath = normalizeDirPath(path)
  const fromPath = renderedPath
  const sameDir = fromPath !== null && targetPath === fromPath
  // 离开当前目录：记住它的滚动位置，返回上级/回到主页时恢复（同目录刷新不覆盖记录）
  if (fromPath !== null && !sameDir) {
    saveScrollPosition(fromPath, getListScrollTop())
  }
  const goingUp = fromPath !== null && !sameDir && isParentPath(targetPath, fromPath)

  fileStore.setLoading(true)
  try {
    const res = await getFiles(path)
    // 已有更新的导航请求：丢弃这次过期响应（数据和滚动位置都不动）
    if (seq !== loadSeq) return
    fileStore.setFiles(res.files)
    fileStore.setCurrentPath(res.path)
    sortFiles()
    renderedPath = normalizeDirPath(res.path)
    // 等列表按新数据渲染完成后再设置滚动位置，避免内容高度还没更新（el-table 的数据更新是异步的）
    await nextTick()
    await nextTick()
    if (sameDir) {
      // 同目录刷新（重命名 / 删除等）：保持用户当前滚动位置
      return
    }
    if (goingUp || (fromPath === null && options.restoreScroll)) {
      // 返回上级 / 从查看页、设置页回到主页：恢复该目录上次离开时的位置
      setListScrollTop(getScrollPosition(renderedPath) ?? 0)
    } else {
      // 进入子目录（或首次打开主页）：回到顶部
      setListScrollTop(0)
    }
  } catch (e: any) {
    if (seq !== loadSeq) return
    // 临时记忆的路径已失效（目录被删除等）：回退根目录
    if (path && fileStore.files.length === 0) {
      loadFiles('')
      return
    }
    ElMessage.error(e.response?.data?.message || '加载失败')
  } finally {
    if (seq === loadSeq) fileStore.setLoading(false)
  }
}

const refresh = () => {
  loadFiles(fileStore.currentPath)
}

const navigateInto = (path: string) => {
  loadFiles(path)
}

/** 回到上一级目录（已在根目录时不动作）；上级目录会恢复离开时的滚动位置 */
const navigateUp = () => {
  const current = fileStore.currentPath
  if (!current) return
  const idx = current.lastIndexOf('/')
  loadFiles(idx === -1 ? '' : current.slice(0, idx))
}

const showCreateFolderDialog = () => {
  newFolderName.value = ''
  createFolderVisible.value = true
  closeContextMenu()
}

const createFolder = async () => {
  if (!newFolderName.value.trim()) {
    ElMessage.warning('请输入文件夹名称')
    return
  }
  try {
    await createFolderApi(fileStore.currentPath, newFolderName.value)
    ElMessage.success('创建成功')
    createFolderVisible.value = false
    refresh()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '创建失败')
  }
}

const showCreateFileDialog = () => {
  newFileName.value = ''
  createFileVisible.value = true
  closeContextMenu()
}

const createFile = async () => {
  if (!newFileName.value.trim()) {
    ElMessage.warning('请输入文件名称')
    return
  }
  try {
    await createFileApi(fileStore.currentPath, newFileName.value)
    ElMessage.success('创建成功')
    createFileVisible.value = false
    refresh()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '创建失败')
  }
}

// 重命名对话框
const renameVisible = ref(false)
const renameNewName = ref('')
const renameTarget = ref<FileItem | null>(null)

const showRenameDialog = (file: FileItem) => {
  renameTarget.value = file
  renameNewName.value = file.name
  renameVisible.value = true
  closeContextMenu()
}

const showRenameDialogFromContextMenu = () => {
  if (contextMenuRow.value) {
    showRenameDialog(contextMenuRow.value)
  }
}

const showRenameDialogFromSelection = () => {
  if (fileStore.selectedFiles.length === 1) {
    const file = fileStore.files.find((f) => f.path === fileStore.selectedFiles[0])
    if (file) {
      showRenameDialog(file)
    }
  }
}

const handleRename = async () => {
  if (!renameTarget.value) return
  if (!renameNewName.value.trim()) {
    ElMessage.warning('请输入新名称')
    return
  }
  if (renameNewName.value === renameTarget.value.name) {
    renameVisible.value = false
    return
  }
  try {
    await renameFile(renameTarget.value.path, renameNewName.value)
    ElMessage.success('重命名成功')
    renameVisible.value = false
    renameTarget.value = null
    refresh()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '重命名失败')
  }
}

const handleSelectionChange = (paths: string[]) => {
  fileStore.setSelectedFiles(paths)
}

const handleBatchDelete = async () => {
  if (fileStore.selectedFiles.length === 0) {
    ElMessage.warning('请先选择文件')
    return
  }

  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${fileStore.selectedFiles.length} 个文件/文件夹吗？此操作不可恢复。`,
      '确认删除',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }

  try {
    const result = await batchDeleteFiles(fileStore.selectedFiles)
    if (result.failed.length === 0) {
      ElMessage.success(`成功删除 ${result.success} 个文件/文件夹`)
    } else if (result.success > 0) {
      ElMessage.warning(`成功删除 ${result.success} 个，${result.failed.length} 个失败`)
    } else {
      ElMessage.error('删除失败')
    }
    fileStore.setSelectedFiles([])
    refresh()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '删除失败')
  }
}

const handleBatchMove = () => {
  if (fileStore.selectedFiles.length === 0) {
    ElMessage.warning('请先选择文件')
    return
  }

  const names = fileStore.selectedFiles.map((path) => {
    const parts = path.split('/')
    return parts[parts.length - 1]
  })

  progress.showBatchMoveDialog(fileStore.selectedFiles, names)
}

/** 构建条件刷新回调：仅当当前目录是移动源目录时才刷新 */
const makeConditionalRefresh = (sourcePaths: string[]) => {
  return () => {
    const sourceDirs = new Set(sourcePaths.map((p) => p.substring(0, p.lastIndexOf('/'))))
    if (sourceDirs.has(fileStore.currentPath)) {
      refresh()
    }
  }
}

const handleBatchDownload = async () => {
  if (fileStore.isSingleFileSelected) {
    try {
      await downloadFile(fileStore.selectedFiles[0])
    } catch (e: any) {
      ElMessage.error(e.message || '下载失败')
    }
  }
}

const handleCancelSelection = () => {
  fileTableRef.value?.tableRef?.clearSelection()
  fileStore.setSelectedFiles([])
}

/** 切换文件显示布局：持久化并在切换时清空选中（避免两套视图的选中状态不同步） */
const handleViewModeChange = (mode: FileViewMode) => {
  if (mode !== 'list' && mode !== 'grid') return
  if (mode === viewMode.value) return
  viewMode.value = mode
  try {
    localStorage.setItem(STORAGE_KEY_VIEW_MODE, mode)
  } catch {
    // localStorage 不可用时仅本次会话生效
  }
  handleCancelSelection()
}

onMounted(() => {
  // 从其他页面返回主页时恢复上次查看的路径（用后即焚）；
  // 刷新不经过本流程（没有离开主页的写入），因此刷新始终从 storageRoot 开始
  let savedPath: string | null = null
  try {
    savedPath = sessionStorage.getItem(STORAGE_KEY_FILE_PATH)
    sessionStorage.removeItem(STORAGE_KEY_FILE_PATH)
  } catch {
    savedPath = null
  }
  // 有离开时的路径记忆 = 从查看页/设置页返回：顺带恢复离开主页时的列表滚动位置
  loadFiles(savedPath ?? '', { restoreScroll: savedPath !== null })
  taskStore.init()

  // 监听 Ctrl+F 快捷键打开搜索
  document.addEventListener('keydown', handleKeydown)
})

// 键盘快捷键处理
const handleKeydown = (e: KeyboardEvent) => {
  // Ctrl+F 或 Cmd+F (Mac) 打开搜索
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
    e.preventDefault()
    toolbarRef.value?.openSearchPopover()
  }
}

// 离开主页（进入设置/插件等页面）时临时保存当前路径，供返回时恢复；
// 浏览器整页刷新不会触发卸载钩子，因此刷新不会残留记忆
onBeforeUnmount(() => {
  try {
    sessionStorage.setItem(STORAGE_KEY_FILE_PATH, fileStore.currentPath)
  } catch {
    // sessionStorage 不可用，跳过记忆
  }
  // 离开主页（进入查看页/设置页等）时记住当前目录的滚动位置，回来时恢复
  if (renderedPath !== null) saveScrollPosition(renderedPath, getListScrollTop())
  // 移除键盘事件监听
  document.removeEventListener('keydown', handleKeydown)
})

// 离开主页时清空选择，避免 store 中的选中状态残留到其他页面/再次返回时显示
onUnmounted(() => {
  fileStore.setSelectedFiles([])
})
</script>

<style scoped>
.file-manager {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 16px 20px;
  background: transparent;
}

.file-manager > :first-child {
  flex-shrink: 0;
}

@media (width <= 768px) {
  .file-manager {
    padding: calc(8px + env(safe-area-inset-top)) calc(8px + env(safe-area-inset-right))
      calc(8px + env(safe-area-inset-bottom)) calc(8px + env(safe-area-inset-left));
  }
}
</style>
