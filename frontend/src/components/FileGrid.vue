<template>
  <div ref="containerRef" v-loading="loading" class="file-grid" @click.self="onBackgroundClick">
    <div v-if="files.length === 0" class="grid-empty">
      {{ searchQuery ? '无匹配的文件' : '空文件夹' }}
    </div>
    <template v-else>
      <div
        v-for="(row, index) in files"
        :key="row.path"
        :ref="(el) => setTileRef(row.path, el)"
        :data-path="row.path"
        class="grid-tile"
        :class="{
          'is-selected': selectedSet.has(row.path),
          'is-folder': row.isDirectory && !row.broken,
          'is-broken': row.broken,
        }"
        @click="onTileClick($event, row, index)"
        @dblclick="onTileDblClick(row)"
        @contextmenu="onTileContextmenu($event, row)"
      >
        <!-- 移动端：沿用列表卡片的触屏交互——复选框选择、更多按钮调出底部动作面板 -->
        <template v-if="isMobile">
          <span class="tile-select" @click.stop>
            <el-checkbox
              :model-value="selectedSet.has(row.path)"
              :disabled="row.broken"
              :aria-label="`选择 ${row.name}`"
              @change="onTileCheckChange(row, $event)"
            />
          </span>
          <el-button
            class="tile-more"
            text
            circle
            :title="`更多操作：${row.name}`"
            :aria-label="`更多操作：${row.name}`"
            @click.stop="onTileMore($event, row)"
          >
            <el-icon><MoreFilled /></el-icon>
          </el-button>
        </template>
        <div class="tile-thumb">
          <img
            v-if="thumbUrls[row.path]"
            class="tile-thumb-img"
            :src="thumbUrls[row.path]"
            :alt="row.name"
            draggable="false"
          />
          <el-icon v-else :size="72" class="tile-fallback-icon">
            <Picture v-if="!row.isDirectory && isImageFileName(row.name)" />
            <Folder v-else-if="row.isDirectory" />
            <Document v-else />
          </el-icon>
          <span v-if="row.broken" class="tile-broken-tag" title="符号链接，目标不存在">失效</span>
        </div>
        <div class="tile-name" :class="{ 'is-openable': isFileOpenable(row) }" :title="row.name">
          <template v-if="searchQuery">
            <span v-html="highlightMatch(row.name, searchQuery)"></span>
          </template>
          <template v-else>{{ row.name }}</template>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import { Folder, Document, Picture, MoreFilled } from '@element-plus/icons-vue'
import type { FileItem } from '@/types'
import { highlightMatch } from '@/utils/highlight'
import { useMobile } from '@/composables/useMobile'
import { isFileOpenable, openFileWithHandler } from '@/utils/fileOpen'
import {
  getCachedThumbnailUrl,
  isImageFileName,
  isThumbnailCandidate,
  loadThumbnailUrl,
} from '@/utils/thumbnail'

const props = defineProps<{
  files: FileItem[]
  loading: boolean
  searchQuery?: string
  /** 已选中的文件路径（单一数据源在 store，网格只负责渲染与上报） */
  selectedPaths?: string[]
}>()

const emit = defineEmits<{
  open: [path: string]
  contextmenu: [event: MouseEvent, row: FileItem]
  selectionChange: [paths: string[]]
}>()

const { isMobile } = useMobile()

const containerRef = ref<HTMLElement>()

/** 当前已加载的缩略图（path → object URL） */
const thumbUrls = ref<Record<string, string>>({})
/** 已确认没有缩略图的 path（无图片的文件夹、生成失败等） */
const failedPaths = ref<Set<string>>(new Set())

const selectedPaths = computed(() => props.selectedPaths ?? [])
const selectedSet = computed(() => new Set(selectedPaths.value))

/** Shift 连选锚点（当前文件列表中的下标） */
const anchorIndex = ref<number | null>(null)

const tileEls = new Map<string, HTMLElement>()
let observer: IntersectionObserver | null = null

const ensureThumb = async (row: FileItem) => {
  if (!isThumbnailCandidate(row)) return
  if (failedPaths.value.has(row.path) || thumbUrls.value[row.path]) return
  const cached = getCachedThumbnailUrl(row)
  if (cached) {
    thumbUrls.value = { ...thumbUrls.value, [row.path]: cached }
    return
  }
  const url = await loadThumbnailUrl(row)
  // 加载期间列表已刷新/已切目录 → 丢弃过期结果
  if (!props.files.includes(row)) return
  if (url) {
    thumbUrls.value = { ...thumbUrls.value, [row.path]: url }
  } else {
    failedPaths.value = new Set(failedPaths.value).add(row.path)
  }
}

const setupObserver = () => {
  observer?.disconnect()
  observer = null
  // 测试/旧环境无 IntersectionObserver：直接加载全部候选
  if (typeof IntersectionObserver === 'undefined') {
    for (const row of props.files) void ensureThumb(row)
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const path = (entry.target as HTMLElement).dataset.path
        const row = props.files.find((f) => f.path === path)
        if (row) void ensureThumb(row)
        observer?.unobserve(entry.target)
      }
    },
    { root: containerRef.value ?? null, rootMargin: '200px 0px' }
  )
  for (const el of tileEls.values()) observer.observe(el)
}

const setTileRef = (path: string, el: Element | ComponentPublicInstance | null) => {
  const node = el instanceof HTMLElement ? el : null
  const prev = tileEls.get(path)
  if (prev && prev !== node) observer?.unobserve(prev)
  if (node) {
    tileEls.set(path, node)
    observer?.observe(node)
  } else {
    tileEls.delete(path)
  }
}

/** 打开条目：文件夹进入目录，文件分发给平台注册的打开 handler */
const openTile = (row: FileItem) => {
  if (row.isDirectory) {
    emit('open', row.path)
    return
  }
  openFileWithHandler(row)
}

/**
 * 单击：
 * - 桌面端选中（Ctrl/Cmd 切换、Shift 连选），双击才打开，符合图标视图习惯
 * - 移动端直接打开（沿用列表卡片「点一下即打开」）；选择走 tile 左上角复选框
 */
const onTileClick = (e: MouseEvent, row: FileItem, index: number) => {
  if (row.broken) return
  if (isMobile.value) {
    // 触屏连点/双击时第二下 detail > 1：第一下已经打开，避免导航后再次触发
    if (e.detail > 1) return
    openTile(row)
    return
  }
  const current = selectedPaths.value
  if (e.shiftKey && anchorIndex.value !== null) {
    const start = Math.min(anchorIndex.value, index)
    const end = Math.max(anchorIndex.value, index)
    const range = props.files
      .slice(start, end + 1)
      .filter((f) => !f.broken)
      .map((f) => f.path)
    const base = e.ctrlKey || e.metaKey ? current : []
    emit('selectionChange', Array.from(new Set([...base, ...range])))
    return
  }
  if (e.ctrlKey || e.metaKey) {
    const next = current.includes(row.path)
      ? current.filter((p) => p !== row.path)
      : [...current, row.path]
    emit('selectionChange', next)
  } else {
    emit('selectionChange', [row.path])
  }
  anchorIndex.value = index
}

const onBackgroundClick = () => {
  if (selectedPaths.value.length > 0) emit('selectionChange', [])
}

const onTileDblClick = (row: FileItem) => {
  // 移动端单击已经打开，不再响应双击（避免连点重复打开）
  if (isMobile.value || row.broken) return
  openTile(row)
}

/** 移动端：复选框勾选/取消选中 */
const onTileCheckChange = (row: FileItem, value: boolean) => {
  if (row.broken) return
  const current = selectedPaths.value
  const next = value
    ? Array.from(new Set([...current, row.path]))
    : current.filter((p) => p !== row.path)
  emit('selectionChange', next)
}

/** 移动端：「更多」按钮复用右键菜单事件（先不改变选中态，与列表卡片一致） */
const onTileMore = (e: MouseEvent, row: FileItem) => {
  e.preventDefault()
  e.stopPropagation()
  emit('contextmenu', e, row)
}

const onTileContextmenu = (e: MouseEvent, row: FileItem) => {
  e.preventDefault()
  e.stopPropagation()
  // 右键未选中的项时先选中它，菜单操作（重命名等）才有明确对象
  if (!row.broken && !selectedSet.value.has(row.path)) emit('selectionChange', [row.path])
  emit('contextmenu', e, row)
}

onMounted(() => {
  setupObserver()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  tileEls.clear()
})

watch(
  () => props.files,
  async (files) => {
    anchorIndex.value = null
    const existing = new Set(files.map((f) => f.path))
    const current = selectedPaths.value
    const stale = current.filter((p) => !existing.has(p))
    if (stale.length > 0) {
      emit(
        'selectionChange',
        current.filter((p) => existing.has(p))
      )
    }
    await nextTick()
    setupObserver()
  }
)
</script>

<style scoped>
.file-grid {
  flex: 1;
  min-height: 0;
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 12px;
  align-content: start;
  background: var(--app-panel);
  border-radius: 8px;
  padding: 16px;
  border: 1px solid var(--app-border);
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
  overflow: auto;
}

.grid-empty {
  grid-column: 1 / -1;
  text-align: center;
  color: var(--app-text-dim);
  padding: 48px 0;
}

.grid-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid transparent;
  cursor: pointer;
  user-select: none;
  transition:
    background 0.15s,
    border-color 0.15s,
    box-shadow 0.15s;
}

/* 移动端浮在缩略图上的选择框与更多按钮 */
.tile-select,
.tile-more {
  position: absolute;
  top: 2px;
  z-index: 2;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--app-panel);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow);
  color: var(--app-text);
}

.tile-select {
  left: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.tile-more {
  right: 2px;
}

.tile-select :deep(.el-checkbox) {
  height: auto;
  margin-right: 0;
}

.grid-tile:hover {
  background: var(--app-accent-bg-hover);
  border-color: var(--app-accent-border-light);
}

.grid-tile.is-selected {
  background: var(--app-accent-bg);
  border-color: var(--app-accent);
  box-shadow: var(--app-glow);
}

.grid-tile.is-broken {
  cursor: default;
  opacity: 0.65;
}

.tile-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 6px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--app-table-row-hover);
  border: 1px solid var(--app-border);
}

.tile-thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.tile-fallback-icon {
  color: var(--app-text-dim);
}

.grid-tile.is-folder .tile-fallback-icon {
  color: var(--app-accent);
}

.tile-broken-tag {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 1px 6px;
  font-size: 11px;
  border-radius: 4px;
  color: #fff;
  background: #f56c6c;
}

.tile-name {
  font-size: 13px;
  line-height: 1.4;
  color: var(--app-text);
  text-align: center;
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.grid-tile.is-folder .tile-name {
  color: var(--app-accent);
}

.tile-name.is-openable {
  cursor: pointer;
  transition: all 0.2s;
  text-shadow: var(--app-text-glow);
}

.tile-name.is-openable:hover {
  text-shadow: var(--app-text-glow-hover);
  text-decoration: underline;
}

:deep(.search-highlight) {
  background-color: rgb(255 215 0 / 30%);
  color: var(--app-text-bright);
  font-weight: 600;
  border-radius: 2px;
  padding: 0 1px;
}

:deep(.el-loading-mask) {
  background: var(--app-mask-bg) !important;
  border-radius: 8px;
}

/* ---- 移动端网格：两列以上紧凑网格，触屏交互由移动端逻辑接管 ---- */
@media (width <= 768px) {
  .file-grid {
    grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
    gap: 10px;
    padding: 10px;
    border-radius: 10px;
  }

  .grid-tile {
    padding: 6px;
    gap: 6px;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }

  .tile-name {
    font-size: 14px;
  }

  /* 失效标签避开左上复选框/右上更多按钮，居中显示 */
  .grid-tile.is-broken .tile-broken-tag {
    top: 6px;
    right: auto;
    left: 50%;
    transform: translateX(-50%);
  }
}
</style>
