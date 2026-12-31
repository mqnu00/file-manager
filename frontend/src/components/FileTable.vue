<template>
  <div ref="listRef" class="file-list" :class="{ 'file-list--mobile': isMobile }">
    <el-table
      v-if="!isMobile"
      ref="tableRef"
      v-loading="loading"
      :data="files"
      style="width: 100%"
      height="100%"
      @row-contextmenu="handleContextmenu"
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="55" :selectable="(row: FileItem) => !row.broken" />
      <el-table-column prop="name" label="名称" min-width="200">
        <template #default="{ row }">
          <div class="file-name">
            <el-icon :size="20">
              <Folder v-if="row.isDirectory" />
              <Document v-else />
            </el-icon>
            <span
              :class="[
                'file-name-text',
                { 'is-folder': row.isDirectory && !row.broken, 'is-openable': isFileOpenable(row) },
              ]"
              @click="onFileNameClick(row)"
            >
              <template v-if="searchQuery">
                <span v-html="highlightMatch(row.name, searchQuery)"></span>
              </template>
              <template v-else>
                {{ row.name }}
              </template>
            </span>
            <el-tag v-if="row.broken" type="danger" size="small" effect="dark"
              >符号链接，目标不存在</el-tag
            >
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="size" label="大小" width="120">
        <template #default="{ row }">
          <span v-if="row.broken" class="broken-text">—</span>
          <span v-else-if="!row.isDirectory">{{ formatSize(row.size) }}</span>
          <span v-else-if="dirSizeTimeout[row.path]" class="timeout-text">计算超时</span>
          <el-button
            v-else-if="!(row.path in dirSizeCache) && !dirSizeLoading[row.path]"
            size="small"
            type="primary"
            link
            @click="$emit('load-dir-size', row.path)"
          >
            计算
          </el-button>
          <el-button v-else-if="dirSizeLoading[row.path]" size="small" link loading />
          <span v-else>{{ formatSize(dirSizeCache[row.path]) }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="modified" label="修改时间" width="180">
        <template #default="{ row }">
          {{ formatTime(row.modified) }}
        </template>
      </el-table-column>
    </el-table>

    <!-- 移动端：列表卡片布局，避免三列表格在窄屏被挤压 -->
    <div v-else v-loading="loading" class="mobile-file-list">
      <div v-if="files.length === 0 && !loading" class="mobile-empty">暂无文件</div>
      <div
        v-for="row in files"
        :key="row.path"
        class="mobile-file-row"
        :class="{
          'is-selected': selectedPaths.includes(row.path),
          'is-broken': row.broken,
        }"
      >
        <span class="mobile-file-check" @click.stop>
          <el-checkbox
            :model-value="selectedPaths.includes(row.path)"
            :disabled="row.broken"
            :aria-label="`选择 ${row.name}`"
            @change="onMobileCheckChange(row, $event)"
          />
        </span>
        <div class="mobile-file-main" @click="onFileNameClick(row)">
          <el-icon :size="22" class="mobile-file-icon">
            <Folder v-if="row.isDirectory" />
            <Document v-else />
          </el-icon>
          <div class="mobile-file-info">
            <span
              :class="[
                'file-name-text',
                { 'is-folder': row.isDirectory && !row.broken, 'is-openable': isFileOpenable(row) },
              ]"
            >
              <template v-if="searchQuery">
                <span v-html="highlightMatch(row.name, searchQuery)"></span>
              </template>
              <template v-else>
                {{ row.name }}
              </template>
            </span>
            <div class="mobile-file-meta">
              <el-tag v-if="row.broken" type="danger" size="small" effect="dark">
                符号链接，目标不存在
              </el-tag>
              <template v-else>
                <span v-if="!row.isDirectory">{{ formatSize(row.size) }}</span>
                <span v-else-if="dirSizeTimeout[row.path]" class="timeout-text">计算超时</span>
                <el-button
                  v-else-if="!(row.path in dirSizeCache) && !dirSizeLoading[row.path]"
                  size="small"
                  type="primary"
                  link
                  class="mobile-size-btn"
                  @click.stop="$emit('load-dir-size', row.path)"
                >
                  计算
                </el-button>
                <el-button
                  v-else-if="dirSizeLoading[row.path]"
                  size="small"
                  link
                  loading
                  class="mobile-size-btn"
                />
                <span v-else>{{ formatSize(dirSizeCache[row.path]) }}</span>
                <span class="mobile-meta-dot">·</span>
                <span>{{ formatTime(row.modified) }}</span>
              </template>
            </div>
          </div>
        </div>
        <el-button
          class="mobile-file-more"
          text
          circle
          :title="`更多操作：${row.name}`"
          :aria-label="`更多操作：${row.name}`"
          @click.stop="onMobileMore($event, row)"
        >
          <el-icon><MoreFilled /></el-icon>
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { Folder, Document, MoreFilled } from '@element-plus/icons-vue'
import type { FileItem } from '@/types'
import { formatSize, formatTime } from '@/utils/format'
import { highlightMatch } from '@/utils/highlight'
import { isFileOpenable, openFileWithHandler } from '@/utils/fileOpen'
import { useMobile } from '@/composables/useMobile'
import type { ElTable } from 'element-plus'

const props = defineProps<{
  files: FileItem[]
  loading: boolean
  dirSizeCache: Record<string, number>
  dirSizeLoading: Record<string, boolean>
  dirSizeTimeout: Record<string, boolean>
  searchQuery?: string
}>()

const emit = defineEmits<{
  open: [path: string]
  contextmenu: [event: MouseEvent, row: FileItem]
  selectionChange: [paths: string[]]
  'load-dir-size': [path: string]
}>()

const { isMobile } = useMobile()
const listRef = ref<HTMLElement>()
const tableRef = ref<InstanceType<typeof ElTable>>()

// 移动端勾选状态（桌面端由 el-table 管理，切换布局时保持最近一次选择）
const selectedPaths = ref<string[]>([])

/** 文件名单击：文件夹进入目录（原有行为）；文件分发给平台注册的打开 handler */
const onFileNameClick = (row: FileItem) => {
  if (row.isDirectory && !row.broken) {
    emit('open', row.path)
    return
  }
  openFileWithHandler(row)
}

const handleContextmenu = (row: FileItem, _index: number, e: MouseEvent) => {
  e.preventDefault()
  e.stopPropagation()
  emit('contextmenu', e, row)
}

const handleSelectionChange = (rows: FileItem[]) => {
  const paths = rows.map((r) => r.path)
  selectedPaths.value = paths
  emit('selectionChange', paths)
}

/** 移动端：复选框 change 事件 -> 切换选中 */
const onMobileCheckChange = (row: FileItem, value: unknown) => {
  toggleMobileSelection(row, Boolean(value))
}

/** 移动端：勾选/取消勾选单行 */
const toggleMobileSelection = (row: FileItem, checked: boolean) => {
  if (row.broken) return
  const next = checked
    ? Array.from(new Set([...selectedPaths.value, row.path]))
    : selectedPaths.value.filter((p) => p !== row.path)
  selectedPaths.value = next
  emit('selectionChange', next)
}

/** 移动端：点击「更多」按钮复用右键菜单事件，由父级定位/弹出 */
const onMobileMore = (e: MouseEvent, row: FileItem) => {
  e.preventDefault()
  e.stopPropagation()
  emit('contextmenu', e, row)
}

// 列表刷新后清理已不存在的路径，避免残留选择导致批量操作落到旧文件
watch(
  () => props.files,
  (files) => {
    const valid = new Set(files.map((f) => f.path))
    const next = selectedPaths.value.filter((p) => valid.has(p))
    if (next.length !== selectedPaths.value.length) {
      selectedPaths.value = next
      emit('selectionChange', next)
    }
  }
)

/**
 * 桌面端 el-table 内部的纵向滚动容器（Element Plus 自带 el-scrollbar）。
 * 注意：这里读取依赖 Element Plus 内部类名（.el-table__body-wrapper .el-scrollbar__wrap）；
 * 写入走公开 API `ElTable.setScrollTop`。升级 Element Plus 后若表体结构变化，
 * 读取可能拿不到（返回 0），届时需要按新版内部结构或表格暴露的滚动 API 调整。
 */
const getTableWrap = (): HTMLElement | null =>
  (tableRef.value?.$el as HTMLElement | undefined)?.querySelector(
    '.el-table__body-wrapper .el-scrollbar__wrap'
  ) ?? null

/** 当前列表纵向滚动位置（桌面端取 el-table 内部滚动，窄屏卡片取根容器） */
const getScrollTop = (): number => {
  if (isMobile.value) return listRef.value?.scrollTop ?? 0
  return getTableWrap()?.scrollTop ?? 0
}

/** 设置列表纵向滚动位置（切换目录后回顶部 / 返回上级恢复位置） */
const setScrollTop = (top: number): void => {
  const value = Math.max(0, top)
  if (isMobile.value) {
    if (listRef.value) listRef.value.scrollTop = value
    return
  }
  tableRef.value?.setScrollTop?.(value)
}

defineExpose({ tableRef, getScrollTop, setScrollTop })
</script>

<style scoped>
.file-list {
  flex: 1;
  min-height: 0;
  background: var(--app-panel);
  border-radius: 8px;
  padding: 16px;
  border: 1px solid var(--app-border);
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
  overflow: auto;
}

.file-name {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--app-text);
}

.file-name-text {
  cursor: default;
  color: var(--app-text);
}

.file-name-text.is-folder {
  cursor: pointer;
  text-decoration: none;
  transition: all 0.2s;
  color: var(--app-accent);
  text-shadow: var(--app-text-glow);
}

.file-name-text.is-folder:hover {
  color: var(--app-accent);
  text-shadow: var(--app-text-glow-hover);
  text-decoration: underline;
}

.broken-text {
  color: var(--app-text-dim);
  font-style: italic;
}

.timeout-text {
  color: #f56c6c;
  font-size: 12px;
}

/* ---- 移动端列表卡片 ---- */
.mobile-file-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 100%;
}

.mobile-empty {
  padding: 48px 16px;
  text-align: center;
  font-size: 14px;
  color: var(--app-text-dim);
}

.mobile-file-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 10px 4px 10px 0;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  background: var(--app-accent-bg-subtle);
  transition:
    border-color 0.2s,
    background 0.2s;
}

.mobile-file-row.is-selected {
  border-color: var(--app-accent);
  background: var(--app-accent-bg-hover);
}

.mobile-file-row.is-broken {
  opacity: 0.8;
}

.mobile-file-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 44px;
  min-height: 44px;
}

.mobile-file-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 2px 0;
  cursor: pointer;
}

.mobile-file-icon {
  flex-shrink: 0;
  color: var(--app-accent);
}

.mobile-file-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mobile-file-info .file-name-text {
  display: block;
  font-size: 15px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.mobile-file-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--app-text-dim);
  line-height: 1.4;
}

.mobile-meta-dot {
  opacity: 0.6;
}

.mobile-size-btn {
  height: auto !important;
  min-height: 24px !important;
  padding: 0 !important;
  font-size: 12px;
}

.mobile-file-more {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  color: var(--app-text-dim);
}

:deep(.el-table) {
  --el-table-bg-color: transparent;
  --el-table-tr-bg-color: transparent;
  --el-table-header-bg-color: var(--app-table-header-bg);
  --el-table-row-hover-bg-color: var(--app-table-row-hover);
  --el-table-border-color: var(--app-table-cell-border);
  --el-table-text-color: var(--app-text);
  --el-table-header-text-color: var(--app-accent);
}

:deep(.el-table th) {
  background: var(--app-table-header-bg) !important;
  border-bottom: 1px solid var(--app-table-header-border) !important;
  font-weight: 600;
  letter-spacing: 0.5px;
}

:deep(.el-table td) {
  border-bottom: 1px solid var(--app-table-cell-border) !important;
}

:deep(.el-table tr:hover > td) {
  background: var(--app-table-row-hover) !important;
}

:deep(.el-table .el-table__cell) {
  color: var(--app-text);
}

:deep(.el-checkbox__inner) {
  background: var(--app-accent-bg) !important;
  border-color: var(--app-checkbox-border) !important;
}

:deep(.el-checkbox__input.is-checked .el-checkbox__inner) {
  background: var(--app-accent) !important;
  border-color: var(--app-accent) !important;
  box-shadow: var(--app-checkbox-shadow);
}

:deep(.el-loading-mask) {
  background: var(--app-mask-bg) !important;
}

:deep(.search-highlight) {
  background-color: rgb(255 215 0 / 30%);
  color: var(--app-text-bright);
  font-weight: 600;
  border-radius: 2px;
  padding: 0 1px;
}

@media (width <= 768px) {
  .file-list {
    padding: 8px;
    border-radius: 10px;
  }

  .mobile-file-list {
    gap: 6px;
  }
}
</style>
