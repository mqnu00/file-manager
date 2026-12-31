<template>
  <div class="toolbar">
    <div class="toolbar-top">
      <div class="breadcrumb-row">
        <el-button
          class="up-btn"
          size="small"
          :disabled="!canGoUp"
          title="回到上一级"
          aria-label="回到上一级"
          @click="$emit('go-up')"
        >
          <el-icon><Back /></el-icon>
          <span class="btn-label">上一级</span>
        </el-button>
        <div ref="breadcrumbRef" class="breadcrumb">
          <el-link class="breadcrumb-home" @click="$emit('navigate', -1)">
            <el-icon><HomeFilled /></el-icon>
          </el-link>
          <template v-for="(part, index) in breadcrumbParts" :key="index">
            <span class="separator">/</span>
            <el-link @click="$emit('navigate', index)">
              {{ part }}
            </el-link>
          </template>
        </div>
      </div>

      <div class="actions">
        <el-select
          :model-value="sortBy"
          size="small"
          class="sort-select"
          @update:model-value="$emit('sort-change', $event)"
        >
          <template #prefix>
            <el-icon style="cursor: pointer; margin-right: 4px" @click.stop="$emit('toggle-sort')">
              <ArrowUp v-if="sortOrder === 'asc'" /><ArrowDown v-else />
            </el-icon>
          </template>
          <el-option label="名称" value="name" />
          <el-option label="类型" value="type" />
          <el-option label="修改时间" value="modified" />
          <el-option label="大小" value="size" />
        </el-select>
        <el-radio-group
          class="view-mode-toggle"
          :model-value="viewMode"
          size="small"
          @update:model-value="onViewModeChange"
        >
          <el-radio-button value="list" title="信息列表视图" aria-label="信息列表视图">
            <el-icon><List /></el-icon>
          </el-radio-button>
          <el-radio-button value="grid" title="超大图标视图" aria-label="超大图标视图">
            <el-icon><Grid /></el-icon>
          </el-radio-button>
        </el-radio-group>
        <el-dropdown trigger="click" @command="handleCreateCommand">
          <el-button type="primary" size="small" class="create-btn">
            <el-icon><Plus /></el-icon>
            新增
            <el-icon class="el-icon--right"><ArrowDown /></el-icon>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="file">
                <el-icon><DocumentAdd /></el-icon>
                新增文件
              </el-dropdown-item>
              <el-dropdown-item command="folder">
                <el-icon><FolderAdd /></el-icon>
                新增文件夹
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-popover
          ref="searchPopoverRef"
          v-model:visible="searchPopoverVisible"
          placement="bottom"
          :width="340"
          trigger="click"
          popper-class="search-popover-popper"
        >
          <template #reference>
            <el-button size="small" class="search-btn" title="搜索" aria-label="搜索">
              <el-icon><Search /></el-icon>
              <span class="btn-label">搜索</span>
            </el-button>
          </template>
          <div class="search-popover">
            <el-input
              ref="searchInputRef"
              :model-value="searchQuery"
              placeholder="搜索文件/文件夹名称..."
              clearable
              @update:model-value="$emit('update:searchQuery', $event)"
              @keyup.esc="closeSearchPopover"
            >
              <template #prefix>
                <el-icon class="search-icon"><Search /></el-icon>
              </template>
              <template #suffix>
                <span class="search-count" v-if="searchQuery && matchCount > 0">
                  {{ matchCount }} 个匹配
                </span>
                <span class="search-count no-match" v-else-if="searchQuery && matchCount === 0">
                  无匹配
                </span>
              </template>
            </el-input>
            <div class="search-shortcut-hint">快捷键 Ctrl + F · 按 Esc 关闭</div>
          </div>
        </el-popover>
        <el-button
          size="small"
          class="refresh-btn"
          title="刷新"
          aria-label="刷新"
          @click="$emit('refresh')"
        >
          <el-icon><Refresh /></el-icon>
          <span class="btn-label">刷新</span>
        </el-button>
        <el-select
          :model-value="activeTheme.name"
          size="small"
          style="width: 50px"
          class="theme-toggle desktop-secondary"
          @update:model-value="setTheme"
        >
          <template #prefix>
            <el-icon>
              <Sunny v-if="activeTheme.name === 'light'" />
              <Moon v-else-if="activeTheme.name === 'cyber'" />
              <Brush v-else />
            </el-icon>
          </template>
          <el-option v-for="t in themes" :key="t.name" :label="t.label" :value="t.name" />
        </el-select>
        <el-button
          v-for="nav in navActions"
          :key="nav.id"
          size="small"
          class="desktop-secondary"
          :title="nav.label"
          :aria-label="nav.label"
          @click="router.push(nav.path)"
        >
          <el-icon><component :is="nav.icon || Monitor" /></el-icon>
        </el-button>
        <el-button
          size="small"
          class="desktop-secondary"
          title="操作日志"
          aria-label="操作日志"
          @click="router.push('/logs')"
        >
          <el-icon><Document /></el-icon>
        </el-button>
        <el-button
          size="small"
          class="desktop-secondary"
          title="系统配置"
          aria-label="系统配置"
          @click="router.push('/config')"
        >
          <el-icon><Setting /></el-icon>
        </el-button>
        <el-button
          size="small"
          class="desktop-secondary"
          title="插件管理"
          aria-label="插件管理"
          @click="router.push('/plugins')"
        >
          <el-icon><Operation /></el-icon>
        </el-button>
        <el-dropdown
          v-if="isMobile"
          class="mobile-more"
          trigger="click"
          @command="handleMoreCommand"
        >
          <el-button size="small" title="更多" aria-label="更多">
            <el-icon><MoreFilled /></el-icon>
            <span class="btn-label">更多</span>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="t in themes"
                :key="`theme-${t.name}`"
                :command="`theme:${t.name}`"
                :disabled="t.name === activeTheme.name"
              >
                主题：{{ t.label }}{{ t.name === activeTheme.name ? '（当前）' : '' }}
              </el-dropdown-item>
              <el-dropdown-item
                v-for="nav in navActions"
                :key="`nav-${nav.id}`"
                :command="`nav:${nav.path}`"
                divided
              >
                <el-icon><component :is="nav.icon || Monitor" /></el-icon>
                {{ nav.label }}
              </el-dropdown-item>
              <el-dropdown-item command="nav:/logs" divided>
                <el-icon><Document /></el-icon>
                操作日志
              </el-dropdown-item>
              <el-dropdown-item command="nav:/config">
                <el-icon><Setting /></el-icon>
                系统配置
              </el-dropdown-item>
              <el-dropdown-item command="nav:/plugins">
                <el-icon><Operation /></el-icon>
                插件管理
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <div v-if="selectedCount > 0" class="bulk-actions">
      <div class="bulk-actions-inner">
        <div class="bulk-actions-buttons">
          <span class="bulk-actions-count"
            >已选择 <strong>{{ selectedCount }}</strong> 项</span
          >
          <el-button
            v-if="isSingleFileSelected"
            size="small"
            type="success"
            @click="$emit('batch-download')"
          >
            <el-icon><Download /></el-icon>
            下载
          </el-button>
          <el-button
            v-for="action in visibleBulkActions"
            :key="action.id"
            size="small"
            @click="action.onClick()"
          >
            {{ action.label }}
          </el-button>
          <el-button v-if="selectedCount === 1" size="small" @click="$emit('batch-rename')">
            <el-icon><Edit /></el-icon>
            重命名
          </el-button>
          <el-button size="small" @click="$emit('batch-move')">
            <el-icon><Rank /></el-icon>
            移动
          </el-button>
          <el-button size="small" type="danger" @click="$emit('batch-delete')">
            <el-icon><Delete /></el-icon>
            删除
          </el-button>
          <el-button size="small" @click="$emit('cancel-selection')">
            <el-icon><CircleClose /></el-icon>
            取消
          </el-button>
        </div>
        <div>
          <slot name="extra"></slot>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick, computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  FolderAdd,
  Refresh,
  Back,
  HomeFilled,
  ArrowUp,
  ArrowDown,
  Delete,
  Rank,
  Download,
  CircleClose,
  Moon,
  Sunny,
  Brush,
  Setting,
  Monitor,
  Edit,
  Document,
  Operation,
  Plus,
  DocumentAdd,
  Search,
  MoreFilled,
  List,
  Grid,
} from '@element-plus/icons-vue'
import { useTheme } from '@/composables/useTheme'
import { useMobile } from '@/composables/useMobile'
import type { BulkActionView } from '@/pluginActions'
import type { FileViewMode } from '@/types'
import { useNavActions } from '@/pluginNav'

const router = useRouter()
const { themes, activeTheme, setTheme } = useTheme()
const { actions: navActions } = useNavActions()
const { isMobile } = useMobile()

const breadcrumbRef = ref<HTMLElement>()
const searchPopoverRef = ref()
const searchPopoverVisible = ref(false)
const searchInputRef = ref()

const props = withDefaults(
  defineProps<{
    breadcrumbParts: string[]
    sortBy: string
    sortOrder: string
    selectedCount: number
    isSingleFileSelected: boolean
    selectedHasFolder: boolean
    bulkActions: BulkActionView[]
    searchQuery: string
    matchCount: number
    /** 当前文件显示布局（list=信息列表，grid=超大图标） */
    viewMode?: FileViewMode
    /** 是否可回到上一级（当前不在根目录） */
    canGoUp?: boolean
  }>(),
  { viewMode: 'list', canGoUp: false }
)

const visibleBulkActions = computed(() =>
  props.bulkActions.filter((a) =>
    a.visible({ count: props.selectedCount, hasFolder: props.selectedHasFolder })
  )
)

const emit = defineEmits<{
  navigate: [index: number]
  'go-up': []
  'sort-change': [sortBy: string]
  'toggle-sort': []
  'create-folder': []
  'create-file': []
  refresh: []
  'update:searchQuery': [value: string]
  'batch-delete': []
  'batch-move': []
  'batch-download': []
  'batch-rename': []
  'cancel-selection': []
  'update:viewMode': [mode: FileViewMode]
}>()

const handleCreateCommand = (command: string) => {
  if (command === 'file') {
    emit('create-file')
  } else if (command === 'folder') {
    emit('create-folder')
  }
}

/** 视图切换：只接受合法的两种布局，非法值忽略 */
const onViewModeChange = (value: string | number | boolean | undefined) => {
  if (value === 'list' || value === 'grid') emit('update:viewMode', value)
}

/** 移动端「更多」菜单：主题切换 + 页面导航 */
const handleMoreCommand = (command: string) => {
  if (command.startsWith('theme:')) {
    setTheme(command.slice('theme:'.length))
  } else if (command.startsWith('nav:')) {
    router.push(command.slice('nav:'.length))
  }
}

// 路径较深时面包屑横向滚动，自动滚到最右显示当前目录
watch(
  () => props.breadcrumbParts,
  async () => {
    await nextTick()
    const el = breadcrumbRef.value
    if (el) el.scrollLeft = el.scrollWidth
  },
  { deep: true, immediate: true }
)

const closeSearchPopover = () => {
  searchPopoverVisible.value = false
}

// 供父组件通过 ref 调用：打开搜索 popover 并聚焦
const openSearchPopover = async () => {
  searchPopoverVisible.value = true
  await nextTick()
  searchInputRef.value?.focus()
}

defineExpose({ openSearchPopover })
</script>

<style scoped>
.toolbar {
  margin-bottom: 16px;
}

.toolbar-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 20px;
  background: var(--app-panel);
  border-radius: 8px;
  border: 1px solid var(--app-border);
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
}

.breadcrumb-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.up-btn {
  flex-shrink: 0;
  margin-left: 0;
}

.breadcrumb {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}

.breadcrumb::-webkit-scrollbar {
  display: none;
}

.breadcrumb-home {
  display: flex;
  align-items: center;
  font-size: 18px;
}

.breadcrumb :deep(.el-link__inner) {
  color: var(--app-accent) !important;
}

.breadcrumb :deep(.el-link) {
  color: var(--app-accent) !important;
  text-shadow: var(--app-text-shadow);
}

.separator {
  color: var(--app-text-dim);
}

.bulk-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0;
  padding: 8px 20px;
  background: var(--app-accent-bg-subtle);
  border-radius: 6px;
  border: 1px solid var(--app-accent-border-light);
  box-shadow: var(--app-shadow);
  backdrop-filter: var(--app-blur);
}

.bulk-actions-count {
  color: var(--app-accent);
  font-size: 14px;
  margin-right: 8px;
  text-shadow: var(--app-text-shadow);
}

.actions {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}

.theme-toggle {
  margin-left: 4px;
}

:deep(.el-select .el-input__wrapper) {
  background: var(--app-accent-bg) !important;
  border: 1px solid var(--app-accent-border) !important;
  box-shadow: none !important;
}

:deep(.el-select .el-input__inner) {
  color: var(--app-text-bright) !important;
}

:deep(.el-select .el-select__caret) {
  color: var(--app-select-caret) !important;
}

.search-popover {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.search-icon {
  color: var(--app-accent);
}

.search-count {
  font-size: 12px;
  color: var(--app-text-dim);
  margin-right: 4px;
  white-space: nowrap;
}

.search-count.no-match {
  color: #f56c6c;
}

.search-shortcut-hint {
  font-size: 11px;
  color: var(--app-text-dim);
  text-align: right;
}

/* 桌面端默认不显示移动端「更多」入口 */
.mobile-more {
  display: none;
}

.sort-select {
  width: 110px;
}

/*
 * 移动端：面包屑与操作区分两行。
 * 操作区只保留排序 / 新增 / 搜索 / 刷新 / 更多，其余入口收进「更多」菜单；
 * 搜索与刷新在窄屏下仅显示图标以节省横向空间。
 */
@media (width <= 768px) {
  .toolbar {
    margin-bottom: 8px;
  }

  .toolbar-top {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 10px;
  }

  .breadcrumb {
    min-width: 0;
    gap: 6px;
    overflow-x: auto;
    flex-wrap: nowrap;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }

  .breadcrumb::-webkit-scrollbar {
    display: none;
  }

  .breadcrumb > * {
    flex-shrink: 0;
  }

  .breadcrumb-home {
    font-size: 20px;
  }

  .separator {
    margin: 0 -2px;
  }

  .actions {
    flex-wrap: nowrap;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .actions::-webkit-scrollbar {
    display: none;
  }

  .actions > * {
    flex-shrink: 0;
  }

  .desktop-secondary {
    display: none !important;
  }

  .mobile-more {
    display: inline-flex;
  }

  .sort-select {
    width: 104px;
  }

  .theme-toggle {
    margin-left: 0;
  }

  .bulk-actions {
    align-items: stretch;
    margin: 8px 0;
    padding: 8px 10px;
    border-radius: 8px;
  }

  .bulk-actions-inner {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
  }

  .bulk-actions-buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .bulk-actions-count {
    width: 100%;
    margin-right: 0;
    margin-bottom: 2px;
  }

  .bulk-actions-buttons :deep(.el-button) {
    margin-left: 0;
  }

  .search-shortcut-hint {
    display: none;
  }
}

@media (width <= 420px) {
  .btn-label {
    display: none;
  }

  .create-btn .btn-label {
    display: inline;
  }

  .actions :deep(.el-button) {
    padding-left: 8px;
    padding-right: 8px;
  }
}

.view-mode-toggle {
  flex-shrink: 0;

  /* 跟随主题令牌换肤：白天/赛博/初音未来以及后续插件主题都无需单独适配 */
  --el-radio-button-checked-bg-color: var(--app-accent-bg-hover);
  --el-radio-button-checked-text-color: var(--app-accent);
  --el-radio-button-checked-border-color: var(--app-accent);
}

.view-mode-toggle :deep(.el-radio-button__inner) {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  color: var(--app-text);
  background-color: var(--app-input-bg);
  outline-color: var(--app-border);
  transition:
    color 0.15s,
    background-color 0.15s,
    outline-color 0.15s,
    box-shadow 0.15s;
}

.view-mode-toggle :deep(.el-radio-button__inner:hover) {
  color: var(--app-accent);
  background-color: var(--app-accent-bg);
  outline-color: var(--app-accent);
}

.view-mode-toggle :deep(.el-radio-button__original-radio:focus-visible + .el-radio-button__inner) {
  outline-color: var(--app-accent);
}

.view-mode-toggle
  :deep(
    .el-radio-button.is-active
      .el-radio-button__original-radio:not(:disabled)
      + .el-radio-button__inner
  ) {
  /* 抬一层，选中段的 outline 不被相邻未选中段的 outline 盖住 */
  z-index: 1;
  color: var(--app-accent);
  background-color: var(--app-accent-bg-hover);
  outline-color: var(--app-accent);
  box-shadow: var(--app-glow) !important;
}
</style>
