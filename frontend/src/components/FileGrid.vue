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
        <div
          class="tile-thumb"
          @mouseenter="onThumbMouseEnter(row)"
          @mouseleave="onThumbMouseLeave(row)"
          @touchstart="onThumbTouchStart($event, row)"
          @touchmove="onThumbTouchMove"
          @touchend="onThumbTouchEnd"
          @touchcancel="onThumbTouchEnd"
          @contextmenu="onThumbContextmenu"
        >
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

    <Teleport to="body">
      <div
        v-if="previewVisible"
        class="grid-preview"
        role="dialog"
        aria-modal="true"
        :aria-label="`全屏预览 ${previewName}`"
        @click="onPreviewClick"
        @mousedown="onPreviewMouseDown"
        @wheel.prevent="onPreviewWheel"
        @touchstart="onPreviewTouchStart"
        @touchmove.prevent="onPreviewTouchMove"
        @touchend="onPreviewTouchEnd"
        @touchcancel="onPreviewTouchEnd"
        @contextmenu="onPreviewContextmenu"
      >
        <img
          v-if="previewSrc"
          class="grid-preview-img"
          :src="previewSrc"
          :alt="previewName"
          :style="previewTransformStyle"
          draggable="false"
          @load="onPreviewImgLoad"
        />
        <div class="grid-preview-controls" data-preview-ctl @click.stop @mousedown.stop>
          <button
            type="button"
            class="grid-preview-ctl-btn"
            title="缩小"
            aria-label="缩小"
            :disabled="previewScale <= PREVIEW_MIN_SCALE"
            @click="zoomPreviewBy(-PREVIEW_ZOOM_STEP)"
          >
            −
          </button>
          <button
            type="button"
            class="grid-preview-ctl-btn grid-preview-ctl-scale"
            title="重置缩放"
            aria-label="重置缩放"
            @click="resetPreviewZoom"
          >
            {{ previewZoomPercent }}%
          </button>
          <button
            type="button"
            class="grid-preview-ctl-btn"
            title="放大"
            aria-label="放大"
            :disabled="previewScale >= PREVIEW_MAX_SCALE"
            @click="zoomPreviewBy(PREVIEW_ZOOM_STEP)"
          >
            ＋
          </button>
        </div>
      </div>
    </Teleport>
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
import { createToken, streamUrl } from '@/api/fileIO'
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

/** 桌面端：悬浮缩略图多久后显示全屏预览（ms） */
const HOVER_PREVIEW_DELAY_MS = 2000
/** 移动端：长按缩略图多久后显示全屏预览（ms） */
const LONG_PRESS_DELAY_MS = 500
/** 移动端：手指移动超过该距离视为滚动/拖动，取消长按预览（px） */
const TOUCH_MOVE_TOLERANCE_PX = 10
/** 拖动/滑动超过该距离才视为平移，否则按点击处理（px） */
const PREVIEW_TAP_SLOP = 8
/** 全屏预览缩放范围与步进 */
const PREVIEW_MIN_SCALE = 0.5
const PREVIEW_MAX_SCALE = 5
const PREVIEW_ZOOM_STEP = 0.25
const PREVIEW_WHEEL_STEP = 0.1

/** 全屏原图预览状态（先显示已有缩略图，原图加载完成后替换） */
const previewVisible = ref(false)
const previewSrc = ref('')
const previewName = ref('')
const previewScale = ref(1)
const previewOffsetX = ref(0)
const previewOffsetY = ref(0)
const previewNaturalW = ref(0)
const previewNaturalH = ref(0)
let previewSeq = 0
let previewListenersAttached = false

/** 桌面端平移（鼠标按住拖动）状态 */
let previewDragging = false
let previewDragMoved = false
let previewDragStartX = 0
let previewDragStartY = 0
let previewDragStartOffsetX = 0
let previewDragStartOffsetY = 0

/** 移动端平移/双指捏合状态 */
let previewTouchMode: 'none' | 'pan' | 'pinch' = 'none'
let previewTouchId: number | null = null
let previewTouchStartX = 0
let previewTouchStartY = 0
let previewTouchStartOffsetX = 0
let previewTouchStartOffsetY = 0
let previewPinchStartDist = 1
let previewPinchStartScale = 1
let previewPinchStartOffsetX = 0
let previewPinchStartOffsetY = 0
let previewPinchStartMidX = 0
let previewPinchStartMidY = 0
/** 刚结束拖动/捏合时抑制随后的 click，避免误关闭预览 */
let suppressPreviewClickUntil = 0

/** 桌面端悬浮计时（只对当前悬浮的缩略图生效） */
let hoverTimer: ReturnType<typeof setTimeout> | null = null
let hoverPath: string | null = null
/** 已弹出预览的缩略图路径（关闭后用于抑制同一张图在未离开前再次触发） */
let previewPath: string | null = null
/** 因点击关闭/Esc 关闭预览的缩略图：短时间内的同图 mouseenter（遮罩移除后的合成事件）不再触发 */
let dismissedHoverPath: string | null = null
let dismissedHoverAt = 0

/** 移动端长按计时；长按后抑制随后的 click，避免松手误触发打开 */
let touchTimer: ReturnType<typeof setTimeout> | null = null
let touchStart: { rowPath: string; identifier: number; x: number; y: number } | null = null
let suppressNextClick = false
let suppressClickTimer: ReturnType<typeof setTimeout> | null = null

const previewTransformStyle = computed(() => ({
  transform: `translate(${previewOffsetX.value}px, ${previewOffsetY.value}px) scale(${previewScale.value})`,
}))
const previewZoomPercent = computed(() => Math.round(previewScale.value * 100))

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
  if (suppressNextClick) {
    suppressNextClick = false
    return
  }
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

function attachPreviewListeners() {
  if (previewListenersAttached) return
  previewListenersAttached = true
  window.addEventListener('mousemove', onPreviewWindowMouseMove)
  window.addEventListener('mouseup', onPreviewWindowMouseUp)
  window.addEventListener('blur', onPreviewBlur)
  window.addEventListener('keydown', onPreviewKeydown)
}

function detachPreviewListeners() {
  if (!previewListenersAttached) return
  previewListenersAttached = false
  window.removeEventListener('mousemove', onPreviewWindowMouseMove)
  window.removeEventListener('mouseup', onPreviewWindowMouseUp)
  window.removeEventListener('blur', onPreviewBlur)
  window.removeEventListener('keydown', onPreviewKeydown)
}

function resetPreviewGesture() {
  previewDragging = false
  previewDragMoved = false
  previewTouchMode = 'none'
  previewTouchId = null
}

function hidePreview() {
  previewSeq++
  previewVisible.value = false
  previewSrc.value = ''
  previewScale.value = 1
  previewOffsetX.value = 0
  previewOffsetY.value = 0
  previewNaturalW.value = 0
  previewNaturalH.value = 0
  resetPreviewGesture()
  detachPreviewListeners()
}

function dismissPreview() {
  dismissedHoverPath = previewPath
  dismissedHoverAt = Date.now()
  hidePreview()
}

function clampPreviewScale(value: number): number {
  return Math.min(PREVIEW_MAX_SCALE, Math.max(PREVIEW_MIN_SCALE, Number(value.toFixed(2))))
}

/** 当前图片 100% 缩放下按 contain 适配视口后的绘制尺寸（用于限制平移边界） */
function getPreviewFitSize(): { width: number; height: number } {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const nw = previewNaturalW.value
  const nh = previewNaturalH.value
  if (nw <= 0 || nh <= 0) return { width: vw, height: vh }
  const ratio = Math.min(vw / nw, vh / nh)
  return { width: nw * ratio, height: nh * ratio }
}

function clampPreviewOffset() {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const { width, height } = getPreviewFitSize()
  const maxX = Math.max(0, (width * previewScale.value - vw) / 2)
  const maxY = Math.max(0, (height * previewScale.value - vh) / 2)
  previewOffsetX.value = Math.min(maxX, Math.max(-maxX, previewOffsetX.value))
  previewOffsetY.value = Math.min(maxY, Math.max(-maxY, previewOffsetY.value))
}

/** 以指定视口坐标为锚点缩放到目标倍数（保持锚点下的画面内容不动） */
function zoomPreviewTo(nextScale: number, clientX: number, clientY: number) {
  const oldScale = previewScale.value
  const next = clampPreviewScale(nextScale)
  if (next === oldScale) return
  const ratio = next / oldScale
  const cx = clientX - window.innerWidth / 2
  const cy = clientY - window.innerHeight / 2
  previewOffsetX.value = (previewOffsetX.value - cx) * ratio + cx
  previewOffsetY.value = (previewOffsetY.value - cy) * ratio + cy
  previewScale.value = next
  clampPreviewOffset()
}

function zoomPreviewBy(delta: number) {
  zoomPreviewTo(previewScale.value + delta, window.innerWidth / 2, window.innerHeight / 2)
}

function resetPreviewZoom() {
  previewScale.value = 1
  previewOffsetX.value = 0
  previewOffsetY.value = 0
}

function onPreviewWheel(e: WheelEvent) {
  if (e.deltaY === 0) return
  zoomPreviewTo(
    previewScale.value + (e.deltaY < 0 ? PREVIEW_WHEEL_STEP : -PREVIEW_WHEEL_STEP),
    e.clientX,
    e.clientY
  )
}

function onPreviewImgLoad(e: Event) {
  const img = e.target as HTMLImageElement | null
  if (!img) return
  previewNaturalW.value = img.naturalWidth
  previewNaturalH.value = img.naturalHeight
  clampPreviewOffset()
}

function onPreviewMouseDown(e: MouseEvent) {
  const target = e.target as Element | null
  if (target && typeof target.closest === 'function' && target.closest('[data-preview-ctl]')) return
  if (e.button !== 0) return
  previewDragging = true
  previewDragMoved = false
  previewDragStartX = e.clientX
  previewDragStartY = e.clientY
  previewDragStartOffsetX = previewOffsetX.value
  previewDragStartOffsetY = previewOffsetY.value
}

function onPreviewWindowMouseMove(e: MouseEvent) {
  if (!previewDragging) return
  const dx = e.clientX - previewDragStartX
  const dy = e.clientY - previewDragStartY
  if (!previewDragMoved && Math.hypot(dx, dy) > PREVIEW_TAP_SLOP) previewDragMoved = true
  if (!previewDragMoved) return
  previewOffsetX.value = previewDragStartOffsetX + dx
  previewOffsetY.value = previewDragStartOffsetY + dy
  clampPreviewOffset()
}

function onPreviewWindowMouseUp() {
  previewDragging = false
}

function startPreviewPan(touch: Touch) {
  previewTouchMode = 'pan'
  previewTouchId = touch.identifier
  previewTouchStartX = touch.clientX
  previewTouchStartY = touch.clientY
  previewTouchStartOffsetX = previewOffsetX.value
  previewTouchStartOffsetY = previewOffsetY.value
}

function startPreviewPinch(touches: TouchList) {
  const first = touches[0]
  const second = touches[1]
  if (!first || !second) return
  previewTouchMode = 'pinch'
  previewTouchId = null
  previewPinchStartDist = Math.max(
    1,
    Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY)
  )
  previewPinchStartScale = previewScale.value
  previewPinchStartOffsetX = previewOffsetX.value
  previewPinchStartOffsetY = previewOffsetY.value
  previewPinchStartMidX = (first.clientX + second.clientX) / 2
  previewPinchStartMidY = (first.clientY + second.clientY) / 2
}

function onPreviewTouchStart(e: TouchEvent) {
  const target = e.target as Element | null
  if (target && typeof target.closest === 'function' && target.closest('[data-preview-ctl]')) return
  if (e.touches.length >= 2) {
    startPreviewPinch(e.touches)
    suppressPreviewClickUntil = Date.now() + 400
    return
  }
  const first = e.touches[0]
  if (first) startPreviewPan(first)
}

function onPreviewTouchMove(e: TouchEvent) {
  if (previewTouchMode === 'none') return
  if (e.touches.length >= 2) {
    if (previewTouchMode !== 'pinch') startPreviewPinch(e.touches)
    const first = e.touches[0]
    const second = e.touches[1]
    if (!first || !second) return
    const dist = Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY)
    const midX = (first.clientX + second.clientX) / 2
    const midY = (first.clientY + second.clientY) / 2
    const nextScale = clampPreviewScale(previewPinchStartScale * (dist / previewPinchStartDist))
    const centerX = window.innerWidth / 2
    const centerY = window.innerHeight / 2
    const qx = (previewPinchStartMidX - centerX - previewPinchStartOffsetX) / previewPinchStartScale
    const qy = (previewPinchStartMidY - centerY - previewPinchStartOffsetY) / previewPinchStartScale
    previewScale.value = nextScale
    previewOffsetX.value = midX - centerX - qx * nextScale
    previewOffsetY.value = midY - centerY - qy * nextScale
    clampPreviewOffset()
    suppressPreviewClickUntil = Date.now() + 400
    return
  }
  if (e.touches.length !== 1) return
  const touch = e.touches[0]
  if (previewTouchMode === 'pinch') startPreviewPan(touch)
  if (previewTouchMode !== 'pan' || touch.identifier !== previewTouchId) return
  const dx = touch.clientX - previewTouchStartX
  const dy = touch.clientY - previewTouchStartY
  if (Math.hypot(dx, dy) <= PREVIEW_TAP_SLOP) return
  previewOffsetX.value = previewTouchStartOffsetX + dx
  previewOffsetY.value = previewTouchStartOffsetY + dy
  clampPreviewOffset()
  suppressPreviewClickUntil = Date.now() + 400
}

function onPreviewTouchEnd(e: TouchEvent) {
  if (previewTouchMode === 'none') return
  if (e.touches.length === 0) {
    previewTouchMode = 'none'
    previewTouchId = null
    return
  }
  if (e.touches.length >= 2) {
    startPreviewPinch(e.touches)
    return
  }
  const remaining = e.touches[0]
  if (remaining) startPreviewPan(remaining)
}

function onPreviewBlur() {
  dismissPreview()
}

function onPreviewKeydown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  ) {
    return
  }
  if (e.key === 'Escape') {
    e.preventDefault()
    dismissPreview()
    return
  }
  if (e.key === '+' || e.key === '=') {
    e.preventDefault()
    zoomPreviewBy(PREVIEW_ZOOM_STEP)
    return
  }
  if (e.key === '-' || e.key === '_') {
    e.preventDefault()
    zoomPreviewBy(-PREVIEW_ZOOM_STEP)
    return
  }
  if (e.key === '0') {
    e.preventDefault()
    resetPreviewZoom()
  }
}

function onPreviewClick() {
  // 拖动平移/双指捏合结束时浏览器可能补发 click，按位移阈值抑制；其余点击（图片/遮罩）关闭预览
  if (previewDragMoved || Date.now() < suppressPreviewClickUntil) {
    previewDragMoved = false
    return
  }
  dismissPreview()
}

const onPreviewContextmenu = (e: MouseEvent) => {
  e.preventDefault()
  e.stopPropagation()
}

function showPreview(src: string) {
  previewSrc.value = src
  if (!previewVisible.value) {
    previewVisible.value = true
    attachPreviewListeners()
  }
}

/** 加载原图（流令牌支持文件夹路径，自动解析为封面图）；失败时保留缩略图 */
async function loadOriginalPreview(row: FileItem, seq: number) {
  try {
    const token = await createToken(row.path)
    if (seq !== previewSeq) return
    const url = streamUrl(token)
    await new Promise<void>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('image load failed'))
      img.src = url
    })
    if (seq !== previewSeq) return
    showPreview(url)
  } catch {
    // 原图不可用（如浏览器不支持该格式、文件夹无图片）：有缩略图则保持缩略图，没有则不显示
  }
}

/** 打开全屏原图预览：先显示已有缩略图，原图就绪后替换 */
function openPreview(row: FileItem) {
  if (row.broken || !isThumbnailCandidate(row)) return
  hidePreview()
  const seq = previewSeq
  previewPath = row.path
  previewName.value = row.name
  const thumb = thumbUrls.value[row.path]
  if (thumb) showPreview(thumb)
  void loadOriginalPreview(row, seq)
}

function clearHoverTimer() {
  if (hoverTimer !== null) {
    clearTimeout(hoverTimer)
    hoverTimer = null
  }
}

function clearTouch() {
  if (touchTimer !== null) {
    clearTimeout(touchTimer)
    touchTimer = null
  }
  touchStart = null
}

function onThumbMouseEnter(row: FileItem) {
  if (isMobile.value || row.broken || !isThumbnailCandidate(row)) return
  // 关闭预览后遮罩移除可能立刻合成一次 mouseenter：短时间内忽略同一张图，避免原地自动重开；
  // 之后用户重新移入（或在 300ms 内移到其他缩略图）都恢复正常触发
  if (dismissedHoverPath === row.path && Date.now() - dismissedHoverAt < 300) return
  dismissedHoverPath = null
  clearHoverTimer()
  hoverPath = row.path
  hoverTimer = setTimeout(() => {
    hoverTimer = null
    if (hoverPath === row.path && props.files.includes(row)) openPreview(row)
    hoverPath = null
  }, HOVER_PREVIEW_DELAY_MS)
}

function onThumbMouseLeave(row: FileItem) {
  if (isMobile.value) return
  if (dismissedHoverPath === row.path) dismissedHoverPath = null
  if (hoverPath === row.path) {
    clearHoverTimer()
    hoverPath = null
  }
}

function onThumbContextmenu(e: MouseEvent) {
  // 移动端长按缩略图用于全屏预览，不弹系统菜单也不触发桌面右键菜单
  if (!isMobile.value) return
  e.preventDefault()
  e.stopPropagation()
}

function onThumbTouchStart(e: TouchEvent, row: FileItem) {
  if (!isMobile.value || row.broken || !isThumbnailCandidate(row)) return
  if (e.touches.length !== 1) return
  clearTouch()
  const touch = e.touches[0]
  touchStart = {
    rowPath: row.path,
    identifier: touch.identifier,
    x: touch.clientX,
    y: touch.clientY,
  }
  touchTimer = setTimeout(() => {
    touchTimer = null
    if (!touchStart || touchStart.rowPath !== row.path) return
    if (!props.files.includes(row)) return
    // 松手后浏览器仍会补发 click，先抑制一次，避免误打开文件/目录
    suppressNextClick = true
    openPreview(row)
  }, LONG_PRESS_DELAY_MS)
}

function onThumbTouchMove(e: TouchEvent) {
  const start = touchStart
  if (!start) return
  const touch = Array.from(e.touches).find((item) => item.identifier === start.identifier)
  if (!touch) return
  const moved = Math.hypot(touch.clientX - start.x, touch.clientY - start.y)
  if (moved <= TOUCH_MOVE_TOLERANCE_PX) return
  if (previewVisible.value) {
    // 长按已弹出全屏预览：只支持点击全屏图片关闭，滑动不再取消；同时阻止底层页面滚动
    if (e.cancelable) e.preventDefault()
    return
  }
  // 长按尚未触发时滑动视为滚动，取消长按
  clearTouch()
}

function onThumbTouchEnd() {
  clearTouch()
  if (suppressNextClick) {
    // click 紧跟在 touchend 后触发：既抑制 tile 误打开，也避免落在全屏层上误关闭预览
    suppressPreviewClickUntil = Date.now() + 300
    // 留一点时间让本次 click 被抑制，再恢复
    if (suppressClickTimer !== null) clearTimeout(suppressClickTimer)
    suppressClickTimer = setTimeout(() => {
      suppressClickTimer = null
      suppressNextClick = false
    }, 350)
  }
}

onMounted(() => {
  setupObserver()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  tileEls.clear()
  hidePreview()
  clearHoverTimer()
  hoverPath = null
  previewPath = null
  dismissedHoverPath = null
  dismissedHoverAt = 0
  clearTouch()
  if (suppressClickTimer !== null) {
    clearTimeout(suppressClickTimer)
    suppressClickTimer = null
  }
  suppressNextClick = false
})

watch(
  () => props.files,
  async (files) => {
    anchorIndex.value = null
    hidePreview()
    clearHoverTimer()
    hoverPath = null
    previewPath = null
    dismissedHoverPath = null
    clearTouch()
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

/** 当前网格纵向滚动位置 */
const getScrollTop = (): number => containerRef.value?.scrollTop ?? 0

/** 设置网格纵向滚动位置（切换目录后回顶部 / 返回上级恢复位置） */
const setScrollTop = (top: number): void => {
  if (containerRef.value) containerRef.value.scrollTop = Math.max(0, top)
}

defineExpose({ getScrollTop, setScrollTop })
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
  -webkit-touch-callout: none;
  -webkit-user-drag: none;
  user-select: none;
}

/* 缩略图由服务端按原比例完整缩放（contain），格子内不裁切，留白显示主题底色 */
.tile-thumb-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  -webkit-touch-callout: none;
  -webkit-user-drag: none;
  user-select: none;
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

/* 全屏原图预览：悬挂到 body，避免被网格滚动容器/backdrop-filter 裁剪 */
.grid-preview {
  position: fixed;
  inset: 0;
  z-index: 4000;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #05070c;
  cursor: default;
  touch-action: none;
  overscroll-behavior: contain;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}

.grid-preview-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transform-origin: center center;
  will-change: transform;
  -webkit-user-drag: none;
  user-select: none;
}

.grid-preview-controls {
  position: absolute;
  left: 50%;
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border: 1px solid rgb(255 255 255 / 16%);
  border-radius: 999px;
  background: rgb(0 0 0 / 55%);
  transform: translateX(-50%);
}

.grid-preview-ctl-btn {
  min-width: 40px;
  height: 40px;
  padding: 0 10px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: #fff;
  font-family: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.grid-preview-ctl-btn:focus-visible {
  outline: 2px solid rgb(255 255 255 / 70%);
  outline-offset: 1px;
}

.grid-preview-ctl-btn:disabled {
  cursor: default;
  opacity: 0.35;
}

.grid-preview-ctl-btn:hover:not(:disabled) {
  background: rgb(255 255 255 / 18%);
}

.grid-preview-ctl-scale {
  min-width: 64px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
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
