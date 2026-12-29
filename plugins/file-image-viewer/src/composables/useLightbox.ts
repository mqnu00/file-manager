/**
 * 全屏看图（灯箱）与手势交互：
 * - 点击舞台图片 → 打开覆盖整个视口的全屏查看层（支持时顺带进入浏览器原生全屏，失败/不支持则仅用全屏层）
 * - 全屏层内点击左半边上一张、右半边下一张；桌面端与移动端一致
 * - 移动端全屏层左右滑动翻页；普通舞台在「适应窗口」状态下也支持左右滑动翻页（放大后滑动为平移图片）
 * - 桌面端舞台点击图片打开全屏，拖拽平移不会误触打开
 *
 * 事件通过 document 级 pointerup 统一收口，避免指针按下后在元素外抬起时丢事件。
 */

import type { FrontendPluginContext } from '@mqn00/file-manager/plugin/frontend'
import { applyDirection, isTapMove, resolveSideClick, resolveSwipe } from '../interactions'

export interface LightboxDeps {
  goPrev(): void
  goNext(): void
  /** 当前是否处于适应窗口（未缩放）状态；用于决定移动端舞台滑动是翻页还是平移 */
  isFitActive(): boolean
}

interface PendingGesture {
  pointerId: number
  pointerType: string
  from: 'stage' | 'overlay'
  startX: number
  startY: number
  rectLeft: number
  rectWidth: number
  cancelled: boolean
}

export function useLightbox(ctx: FrontendPluginContext, deps: LightboxDeps) {
  const { ref, onMounted, onBeforeUnmount } = ctx.Vue

  const open = ref(false)
  /** 本次全屏层是否已进入浏览器原生全屏（仅作退出时同步用） */
  let nativeFs = false
  /** 原生全屏请求序号：关闭/重新打开后作废旧的 Promise 回调 */
  let fsToken = 0

  let pending: PendingGesture | null = null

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

  const openLightbox = () => {
    if (open.value) return
    open.value = true
    pending = null
    requestNativeFullscreen()
  }

  const closeLightbox = () => {
    if (!open.value && !document.fullscreenElement) return
    open.value = false
    pending = null
    fsToken++
    if (nativeFs) exitNativeFullscreen()
  }

  const beginGesture = (e: PointerEvent, from: 'stage' | 'overlay') => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (from === 'overlay') {
      if (!open.value) return
      const target = e.target as Element | null
      // 顶部信息、关闭按钮、左右箭头等控件区域不参与翻页/手势判定
      if (target && typeof target.closest === 'function' && target.closest('[data-fiv-ctl]')) return
    }
    if (pending) {
      // 多指触摸：本次手势作废，避免双指缩放/误触被判为点击或滑动
      pending.cancelled = true
      return
    }
    const rect =
      from === 'overlay' ? (e.currentTarget as HTMLElement).getBoundingClientRect() : null
    pending = {
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      from,
      startX: e.clientX,
      startY: e.clientY,
      rectLeft: rect ? rect.left : 0,
      rectWidth: rect ? rect.width : 0,
      cancelled: false,
    }
  }

  /** 绑定到舞台（.fiv-stage）的 pointerdown */
  const onStagePointerDown = (e: PointerEvent) => {
    if (open.value) return
    beginGesture(e, 'stage')
  }

  /** 绑定到全屏层（.fiv-lightbox）的 pointerdown */
  const onOverlayPointerDown = (e: PointerEvent) => {
    beginGesture(e, 'overlay')
  }

  const onDocPointerUp = (e: PointerEvent) => {
    const p = pending
    if (!p || e.pointerId !== p.pointerId) return
    pending = null
    if (p.cancelled) return
    const dx = e.clientX - p.startX
    const dy = e.clientY - p.startY

    if (p.from === 'overlay') {
      if (!open.value) return
      if (p.pointerType !== 'mouse') {
        // 移动端/触控笔：优先按滑动判定；不足阈值再按点击左右侧判定
        const dir = resolveSwipe(dx, dy)
        if (dir) {
          applyDirection(dir, deps.goPrev, deps.goNext)
          return
        }
      }
      if (isTapMove(dx, dy)) {
        const dir = resolveSideClick(e.clientX, p.rectLeft, p.rectWidth)
        applyDirection(dir, deps.goPrev, deps.goNext)
      }
      return
    }

    // 舞台手势
    if (p.pointerType !== 'mouse') {
      const dir = resolveSwipe(dx, dy)
      if (dir) {
        // 适应窗口时滑动翻页；放大/缩小时滑动交给舞台平移，不翻页
        if (deps.isFitActive()) applyDirection(dir, deps.goPrev, deps.goNext)
        return
      }
    }
    if (isTapMove(dx, dy)) openLightbox()
  }

  const onDocPointerCancel = (e: PointerEvent) => {
    if (pending && pending.pointerId === e.pointerId) pending = null
  }

  onMounted(() => {
    document.addEventListener('pointerup', onDocPointerUp)
    document.addEventListener('pointercancel', onDocPointerCancel)
    document.addEventListener('fullscreenchange', onFullscreenChange)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('pointerup', onDocPointerUp)
    document.removeEventListener('pointercancel', onDocPointerCancel)
    document.removeEventListener('fullscreenchange', onFullscreenChange)
    pending = null
    fsToken++
    if (nativeFs) exitNativeFullscreen()
  })

  return {
    open,
    openLightbox,
    closeLightbox,
    onStagePointerDown,
    onOverlayPointerDown,
  }
}
