/**
 * 全屏看图（灯箱）与手势交互：
 * - 点击舞台图片 → 打开覆盖整个视口的全屏查看层（支持时顺带进入浏览器原生全屏，失败/不支持则仅用全屏层）
 * - 全屏层内点击左半边上一张、右半边下一张；桌面端与移动端一致
 * - 移动端全屏层左右滑动翻页；普通舞台在「适应窗口」状态下也支持左右滑动翻页（放大后滑动为平移图片）
 * - 全屏层缩放：滚轮（桌面）/ 双指捏合（移动端）/ 按钮 / 键盘 + - 0；放大后单指或鼠标拖动平移
 * - 桌面端舞台点击图片打开全屏，拖拽平移不会误触打开
 *
 * 事件通过 document 级 pointerup 统一收口，避免指针按下后在元素外抬起时丢事件。
 */

import type { FrontendPluginContext } from '@mqn00/file-manager/plugin/frontend'
import { applyDirection, isTapMove, resolveSideClick, resolveSwipe } from '../interactions'
import { WHEEL_ZOOM_STEP } from '../constants'
import { shouldRequestNativeFullscreen } from '../webview'
import {
  LIGHTBOX_PAN_THRESHOLD,
  clampLightboxOffset,
  clampLightboxScale,
  lightboxFitSize,
  resolvePinch,
  zoomLightboxOffset,
  type PinchStart,
} from '../zoom'

export interface LightboxDeps {
  goPrev(): void
  goNext(): void
  /** 当前是否处于适应窗口（未缩放）状态；用于决定移动端舞台滑动是翻页还是平移 */
  isFitActive(): boolean
}

/** 舞台（普通查看页）上用于「点击打开全屏 / 滑动翻页」的手势 */
interface StageGesture {
  pointerId: number
  pointerType: string
  startX: number
  startY: number
  cancelled: boolean
}

type OverlayMode = 'tap' | 'pan' | 'pinch' | 'idle'

/** 全屏层手势：点击翻页 / 放大后拖动平移 / 双指捏合缩放 */
interface OverlayGesture {
  mode: OverlayMode
  pointerId: number
  pointerType: string
  startX: number
  startY: number
  rectLeft: number
  rectWidth: number
  startOffsetX: number
  startOffsetY: number
  pinch: PinchStart | null
}

interface OverlayPointer {
  x: number
  y: number
}

export function useLightbox(ctx: FrontendPluginContext, deps: LightboxDeps) {
  const { ref, computed, onMounted, onBeforeUnmount } = ctx.Vue

  const open = ref(false)
  const scale = ref(1)
  const offsetX = ref(0)
  const offsetY = ref(0)
  const scalePercent = computed(() => Math.round(scale.value * 100))

  /** 本次全屏层是否已进入浏览器原生全屏（仅作退出时同步用） */
  let nativeFs = false
  /** 原生全屏请求序号：关闭/重新打开后作废旧的 Promise 回调 */
  let fsToken = 0

  // 全屏层图片与舞台尺寸（用于以鼠标/手指为锚点缩放与限制平移范围）
  let naturalW = 0
  let naturalH = 0
  let stageEl: HTMLElement | null = null
  let overlayEl: HTMLElement | null = null

  let pending: StageGesture | null = null
  let overlayGesture: OverlayGesture | null = null
  const overlayPointers = new Map<number, OverlayPointer>()

  const isControlTarget = (target: EventTarget | null): boolean => {
    const el = target as Element | null
    return !!(el && typeof el.closest === 'function' && el.closest('[data-fiv-ctl]'))
  }

  // ───────────────────────── 缩放/平移 ─────────────────────────

  /** 舞台内容区（扣除 padding 与边框）的位置与尺寸 */
  const getStageBox = () => {
    if (!stageEl) return null
    const rect = stageEl.getBoundingClientRect()
    const cs = window.getComputedStyle(stageEl)
    const padL = parseFloat(cs.paddingLeft) || 0
    const padR = parseFloat(cs.paddingRight) || 0
    const padT = parseFloat(cs.paddingTop) || 0
    const padB = parseFloat(cs.paddingBottom) || 0
    const borderL = parseFloat(cs.borderLeftWidth) || 0
    const borderR = parseFloat(cs.borderRightWidth) || 0
    const borderT = parseFloat(cs.borderTopWidth) || 0
    const borderB = parseFloat(cs.borderBottomWidth) || 0
    const left = rect.left + borderL + padL
    const top = rect.top + borderT + padT
    const width = rect.width - borderL - borderR - padL - padR
    const height = rect.height - borderT - borderB - padT - padB
    if (!(width > 0) || !(height > 0)) return null
    return { width, height, centerX: left + width / 2, centerY: top + height / 2 }
  }

  /** 把偏移限制在图片覆盖范围内；未放大时归零居中 */
  const clampOffsets = () => {
    const box = getStageBox()
    if (!box) return
    const base = lightboxFitSize(naturalW, naturalH, box.width, box.height)
    offsetX.value = clampLightboxOffset(offsetX.value, box.width, base.width, scale.value)
    offsetY.value = clampLightboxOffset(offsetY.value, box.height, base.height, scale.value)
  }

  /** 缩放到指定值；anchor 为相对舞台内容区中心的视口坐标，默认以中心为锚点 */
  const applyZoom = (nextScaleRaw: number, anchorX = 0, anchorY = 0) => {
    const next = clampLightboxScale(nextScaleRaw)
    if (next === scale.value) return
    const nextOffset = zoomLightboxOffset(scale.value, next, offsetX.value, offsetY.value, {
      x: anchorX,
      y: anchorY,
    })
    scale.value = next
    offsetX.value = nextOffset.x
    offsetY.value = nextOffset.y
    clampOffsets()
  }

  /** 以图片中心为锚点按步进缩放（按钮/键盘） */
  const zoomBy = (delta: number) => {
    applyZoom(scale.value + delta, 0, 0)
  }

  const resetZoom = () => {
    scale.value = 1
    offsetX.value = 0
    offsetY.value = 0
  }

  const onImageLoad = (e: Event) => {
    const img = e.target as HTMLImageElement | null
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      naturalW = img.naturalWidth
      naturalH = img.naturalHeight
    }
    clampOffsets()
  }

  const onOverlayWheel = (e: WheelEvent) => {
    if (!open.value) return
    if (isControlTarget(e.target)) return
    e.preventDefault()
    if (!e.deltaY) return
    const delta = e.deltaY < 0 ? WHEEL_ZOOM_STEP : -WHEEL_ZOOM_STEP
    const box = getStageBox()
    applyZoom(
      scale.value + delta,
      box ? e.clientX - box.centerX : 0,
      box ? e.clientY - box.centerY : 0
    )
  }

  // ───────────────────────── 原生全屏同步 ─────────────────────────

  const onFullscreenChange = () => {
    // 用户按 Esc / 浏览器全屏退出按钮离开原生全屏 → 一并关闭全屏查看层
    if (!document.fullscreenElement && nativeFs && open.value) {
      nativeFs = false
      closeLightbox()
    }
  }

  const exitNativeFullscreen = () => {
    nativeFs = false
    if (
      typeof document !== 'undefined' &&
      document.fullscreenElement &&
      typeof document.exitFullscreen === 'function'
    ) {
      void document.exitFullscreen().catch(() => {})
    }
  }

  const requestNativeFullscreen = () => {
    if (typeof document === 'undefined') return
    // Android WebView（Via 等）宿主常按视频全屏惯例把 onShowCustomView 强制横屏；
    // 这类环境只用页面内全屏层，保持竖屏，其余浏览器仍进入原生全屏。
    if (typeof navigator === 'undefined' || !shouldRequestNativeFullscreen(navigator.userAgent)) {
      return
    }
    if (!document.fullscreenEnabled) return
    if (document.fullscreenElement) return
    if (typeof document.documentElement.requestFullscreen !== 'function') return
    const token = ++fsToken
    try {
      nativeFs = true
      const req = document.documentElement.requestFullscreen()
      if (req && typeof req.then === 'function') {
        req
          .then(() => {
            // 请求返回前用户已关闭/重开：退出这次迟到的原生全屏
            if (token !== fsToken || !open.value) {
              if (document.fullscreenElement) exitNativeFullscreen()
            }
          })
          .catch(() => {
            if (token === fsToken) nativeFs = false
          })
      }
    } catch {
      nativeFs = false
    }
  }

  const resetOverlayGesture = () => {
    pending = null
    overlayGesture = null
    overlayPointers.clear()
  }

  const openLightbox = () => {
    if (open.value) return
    open.value = true
    resetOverlayGesture()
    resetZoom()
    naturalW = 0
    naturalH = 0
    requestNativeFullscreen()
  }

  const closeLightbox = () => {
    if (!open.value && !document.fullscreenElement) return
    open.value = false
    resetOverlayGesture()
    resetZoom()
    naturalW = 0
    naturalH = 0
    fsToken++
    if (nativeFs) exitNativeFullscreen()
  }

  // ───────────────────────── 舞台手势（打开全屏 / 滑动翻页） ─────────────────────────

  const onStagePointerDown = (e: PointerEvent) => {
    if (open.value) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (pending) {
      // 多指触摸：本次手势作废，避免双指误判为点击或滑动
      pending.cancelled = true
      return
    }
    pending = {
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      cancelled: false,
    }
  }

  // ───────────────────────── 全屏层手势 ─────────────────────────

  /** 用当前前两个活动指针重新开始捏合（新双指按下或三指抬起后剩余两指） */
  const startPinch = () => {
    const points = Array.from(overlayPointers.values()).slice(0, 2)
    if (points.length < 2) return
    const a = points[0]
    const b = points[1]
    const midClientX = (a.x + b.x) / 2
    const midClientY = (a.y + b.y) / 2
    const box = getStageBox()
    const centerX = box ? box.centerX : 0
    const centerY = box ? box.centerY : 0
    const rect = overlayEl ? overlayEl.getBoundingClientRect() : null
    overlayGesture = {
      mode: 'pinch',
      pointerId: -1,
      pointerType: overlayGesture?.pointerType ?? 'touch',
      startX: midClientX,
      startY: midClientY,
      rectLeft: rect ? rect.left : 0,
      rectWidth: rect ? rect.width : 0,
      startOffsetX: offsetX.value,
      startOffsetY: offsetY.value,
      pinch: {
        scale: scale.value,
        offsetX: offsetX.value,
        offsetY: offsetY.value,
        midX: midClientX - centerX,
        midY: midClientY - centerY,
        dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      },
    }
  }

  /** 绑定到全屏层（.fiv-lightbox）的 pointerdown */
  const onOverlayPointerDown = (e: PointerEvent) => {
    if (!open.value) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (isControlTarget(e.target)) return
    overlayPointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (overlayPointers.size >= 2) {
      startPinch()
      return
    }
    // 捏合结束后剩下的手指不再触发点击/滑动，直到全部抬起
    if (overlayGesture && overlayGesture.mode === 'idle') return
    const rect = overlayEl ? overlayEl.getBoundingClientRect() : null
    overlayGesture = {
      mode: 'tap',
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      rectLeft: rect ? rect.left : 0,
      rectWidth: rect ? rect.width : 0,
      startOffsetX: offsetX.value,
      startOffsetY: offsetY.value,
      pinch: null,
    }
  }

  const onDocPointerMove = (e: PointerEvent) => {
    const pt = overlayPointers.get(e.pointerId)
    if (!pt) return
    pt.x = e.clientX
    pt.y = e.clientY
    const gesture = overlayGesture
    if (!gesture) return

    if (gesture.mode === 'pinch') {
      if (overlayPointers.size < 2 || !gesture.pinch) return
      const points = Array.from(overlayPointers.values()).slice(0, 2)
      const a = points[0]
      const b = points[1]
      const box = getStageBox()
      const midX = (a.x + b.x) / 2 - (box ? box.centerX : 0)
      const midY = (a.y + b.y) / 2 - (box ? box.centerY : 0)
      const next = resolvePinch(
        gesture.pinch,
        { x: midX, y: midY },
        Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
      )
      if (next) {
        scale.value = next.scale
        offsetX.value = next.offsetX
        offsetY.value = next.offsetY
        clampOffsets()
      }
      return
    }

    if (gesture.mode === 'idle' || e.pointerId !== gesture.pointerId) return
    const dx = e.clientX - gesture.startX
    const dy = e.clientY - gesture.startY

    if (gesture.mode === 'tap') {
      if (isTapMove(dx, dy)) return
      // 未放大时拖动不产生平移（触屏留给滑动翻页判定）
      if (scale.value <= LIGHTBOX_PAN_THRESHOLD) return
      gesture.mode = 'pan'
    }

    // 放大后拖动平移（以按下时的偏移与坐标为基准）
    offsetX.value = gesture.startOffsetX + dx
    offsetY.value = gesture.startOffsetY + dy
    clampOffsets()
  }

  const onDocPointerUp = (e: PointerEvent) => {
    // 舞台手势（点击打开全屏 / 滑动翻页）
    const p = pending
    if (p && e.pointerId === p.pointerId) {
      pending = null
      if (p.cancelled) return
      const dx = e.clientX - p.startX
      const dy = e.clientY - p.startY
      if (p.pointerType !== 'mouse') {
        const dir = resolveSwipe(dx, dy)
        if (dir) {
          // 适应窗口时滑动翻页；放大/缩小时滑动交给舞台平移，不翻页
          if (deps.isFitActive()) applyDirection(dir, deps.goPrev, deps.goNext)
          return
        }
      }
      if (isTapMove(dx, dy)) openLightbox()
      return
    }

    // 全屏层手势
    if (!overlayPointers.has(e.pointerId)) return
    overlayPointers.delete(e.pointerId)
    const gesture = overlayGesture
    if (!gesture) return

    if (gesture.mode === 'pinch') {
      if (overlayPointers.size >= 2) {
        startPinch()
        return
      }
      if (overlayPointers.size === 0) {
        overlayGesture = null
        return
      }
      // 捏合结束：剩余手指忽略，直到全部抬起
      gesture.mode = 'idle'
      gesture.pinch = null
      gesture.pointerId = -1
      return
    }

    if (gesture.mode === 'idle') {
      if (overlayPointers.size === 0) overlayGesture = null
      return
    }

    if (e.pointerId !== gesture.pointerId) {
      if (overlayPointers.size === 0) overlayGesture = null
      return
    }

    if (gesture.mode === 'pan') {
      if (overlayPointers.size === 0) overlayGesture = null
      return
    }

    // 点击/滑动判定
    const dx = e.clientX - gesture.startX
    const dy = e.clientY - gesture.startY
    let handled = false
    if (gesture.pointerType !== 'mouse') {
      const dir = resolveSwipe(dx, dy)
      // 放大状态下已进入平移模式，不会走到这里；未放大时滑动翻页
      if (dir && scale.value <= LIGHTBOX_PAN_THRESHOLD) {
        applyDirection(dir, deps.goPrev, deps.goNext)
        handled = true
      }
    }
    if (!handled && isTapMove(dx, dy)) {
      const dir = resolveSideClick(e.clientX, gesture.rectLeft, gesture.rectWidth)
      applyDirection(dir, deps.goPrev, deps.goNext)
    }
    if (overlayPointers.size === 0) overlayGesture = null
  }

  const onDocPointerCancel = (e: PointerEvent) => {
    if (pending && pending.pointerId === e.pointerId) pending = null
    if (!overlayPointers.delete(e.pointerId)) return
    const gesture = overlayGesture
    if (!gesture) return
    if (overlayPointers.size === 0) {
      overlayGesture = null
      return
    }
    if (gesture.mode === 'pinch') {
      gesture.mode = 'idle'
      gesture.pinch = null
      gesture.pointerId = -1
      return
    }
    if (gesture.pointerId === e.pointerId) {
      gesture.mode = 'idle'
      gesture.pointerId = -1
    }
  }

  // ───────────────────────── 元素绑定 ─────────────────────────

  /** 记录全屏层舞台元素（用于计算内容区中心与适配尺寸） */
  const setupStageRef = (el: unknown) => {
    stageEl = (el as HTMLElement | null) || null
  }

  /** 记录全屏层根元素并绑定非 passive 的滚轮缩放监听 */
  const setupOverlayRef = (el: unknown) => {
    const next = (el as HTMLElement | null) || null
    if (next === overlayEl) return
    if (overlayEl) overlayEl.removeEventListener('wheel', onOverlayWheel)
    overlayEl = next
    if (next) next.addEventListener('wheel', onOverlayWheel, { passive: false })
  }

  onMounted(() => {
    document.addEventListener('pointermove', onDocPointerMove)
    document.addEventListener('pointerup', onDocPointerUp)
    document.addEventListener('pointercancel', onDocPointerCancel)
    document.addEventListener('fullscreenchange', onFullscreenChange)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('pointermove', onDocPointerMove)
    document.removeEventListener('pointerup', onDocPointerUp)
    document.removeEventListener('pointercancel', onDocPointerCancel)
    document.removeEventListener('fullscreenchange', onFullscreenChange)
    if (overlayEl) {
      overlayEl.removeEventListener('wheel', onOverlayWheel)
      overlayEl = null
    }
    stageEl = null
    resetOverlayGesture()
    fsToken++
    if (nativeFs) exitNativeFullscreen()
  })

  return {
    open,
    scale,
    offsetX,
    offsetY,
    scalePercent,
    openLightbox,
    closeLightbox,
    resetZoom,
    zoomBy,
    onImageLoad,
    setupStageRef,
    setupOverlayRef,
    onStagePointerDown,
    onOverlayPointerDown,
  }
}
