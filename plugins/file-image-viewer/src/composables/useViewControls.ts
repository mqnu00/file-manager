/**
 * 视图控制：缩放 / 旋转 / 平移 / 适应窗口 / 滚轮 / 拖拽 / transform / 移动端触摸平移。
 *
 * 管理舞台（stage）上的交互与视图状态，并通过 setupStageRef 绑定舞台元素事件、
 * onImgLoad 计算适配比例；document 级 mousemove/mouseup 在挂载/卸载时维护。
 * 舞台尺寸变化（窗口缩放、移动端旋转、浏览器工具栏收起）时重算适应比例：
 * 处于适应状态则跟随更新缩放，用户已手动缩放时只更新基准比例、不打断当前视图。
 */

import type { FrontendPluginContext } from '@mqn00/file-manager/plugin/frontend'
import { WHEEL_ZOOM_STEP } from '../constants'

export function useViewControls(ctx: FrontendPluginContext) {
  const { ref, onMounted, onBeforeUnmount } = ctx.Vue

  const scale = ref(1)
  const rotate = ref(0)
  const offsetX = ref(0)
  const offsetY = ref(0)
  const fitScale = ref(100)
  const naturalW = ref(0)
  const naturalH = ref(0)

  // 拖拽状态（不用 ref，避免触发渲染）
  let dragging = false
  let dragStartX = 0
  let dragStartY = 0
  let dragOriginOffsetX = 0
  let dragOriginOffsetY = 0

  // 单指平移状态（移动端放大后）
  let touchPanning = false
  let touchId: number | null = null
  let touchStartX = 0
  let touchStartY = 0
  let touchOriginOffsetX = 0
  let touchOriginOffsetY = 0

  // 舞台元素（setupStageRef 绑定）与尺寸监听
  let stageEl: HTMLElement | null = null
  let resizeObserver: ResizeObserver | null = null

  /** 重置视图（路径切换/初始加载时调用） */
  const reset = () => {
    scale.value = 1
    rotate.value = 0
    offsetX.value = 0
    offsetY.value = 0
    fitScale.value = 100
    naturalW.value = 0
    naturalH.value = 0
    dragging = false
    touchPanning = false
    touchId = null
  }

  const applyZoom = (delta: number) => {
    scale.value = Math.min(10, Math.max(0.1, Number((scale.value + delta).toFixed(2))))
  }

  /** 以鼠标位置为中心缩放 */
  const zoomAtPoint = (delta: number, clientX: number, clientY: number, stage: HTMLElement) => {
    const rect = stage.getBoundingClientRect()
    const mouseX = clientX - rect.left
    const mouseY = clientY - rect.top
    const imgCenterX = rect.width / 2 + offsetX.value
    const imgCenterY = rect.height / 2 + offsetY.value

    const oldScale = scale.value
    const newScale = Math.min(10, Math.max(0.1, Number((oldScale + delta).toFixed(2))))
    if (newScale === oldScale) return

    const ratio = newScale / oldScale
    const dx = mouseX - imgCenterX
    const dy = mouseY - imgCenterY
    offsetX.value -= dx * (ratio - 1)
    offsetY.value -= dy * (ratio - 1)

    scale.value = newScale
  }

  /** 适应窗口：scale 直接设为图片适配窗口的真实比例 */
  const fitToWindow = () => {
    scale.value = fitScale.value / 100
    rotate.value = 0
    offsetX.value = 0
    offsetY.value = 0
  }

  /** 当前是否处于适应状态（scale 等于适配比例） */
  const isFitActive = () => Math.abs(scale.value - fitScale.value / 100) < 0.005

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault()
    const stage = e.currentTarget as HTMLElement
    const delta = e.deltaY > 0 ? -WHEEL_ZOOM_STEP : WHEEL_ZOOM_STEP
    zoomAtPoint(delta, e.clientX, e.clientY, stage)
  }

  /** 舞台内容区（扣除 padding 与边框）的可用尺寸 */
  const getContentSize = (el: HTMLElement) => {
    let padX = 24
    let padY = 24
    let borderX = 0
    let borderY = 0
    try {
      const cs = window.getComputedStyle(el)
      padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
      padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0)
      borderX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0)
      borderY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0)
    } catch {
      /* 取不到样式时退回默认 12px padding */
    }
    return {
      width: el.clientWidth - padX - borderX,
      height: el.clientHeight - padY - borderY,
    }
  }

  /** 按当前舞台尺寸计算适配比例（百分比）；无法计算返回 null */
  const computeFitPercent = (): number | null => {
    if (!stageEl || naturalW.value <= 0 || naturalH.value <= 0) return null
    const { width, height } = getContentSize(stageEl)
    if (width <= 0 || height <= 0) return null
    const ratio = Math.min(width / naturalW.value, height / naturalH.value)
    if (!Number.isFinite(ratio) || ratio <= 0) return null
    return Math.max(1, Math.round(ratio * 100))
  }

  /** 舞台尺寸变化：重算适应比例；原本处于适应状态则同步缩放，手动缩放时不打断 */
  const recalcFit = () => {
    if (!stageEl || naturalW.value <= 0 || naturalH.value <= 0) return
    const wasFit = isFitActive()
    const next = computeFitPercent()
    if (next === null) return
    fitScale.value = next
    if (wasFit) {
      scale.value = next / 100
      offsetX.value = 0
      offsetY.value = 0
    }
  }

  /** 单指触摸平移：仅非适应状态（已放大/缩小）生效，适应状态留给滑动翻页 */
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1 || isFitActive()) {
      touchPanning = false
      touchId = null
      return
    }
    const t = e.touches[0]
    touchPanning = true
    touchId = t.identifier
    touchStartX = t.clientX
    touchStartY = t.clientY
    touchOriginOffsetX = offsetX.value
    touchOriginOffsetY = offsetY.value
  }

  const onTouchMove = (e: TouchEvent) => {
    if (!touchPanning) return
    if (e.touches.length !== 1) {
      touchPanning = false
      touchId = null
      return
    }
    const t = e.touches[0]
    if (t.identifier !== touchId) return
    e.preventDefault()
    offsetX.value = touchOriginOffsetX + (t.clientX - touchStartX)
    offsetY.value = touchOriginOffsetY + (t.clientY - touchStartY)
  }

  const onTouchEnd = (e: TouchEvent) => {
    if (!touchPanning) return
    const stillTracking =
      touchId !== null &&
      Array.prototype.some.call(e.touches, (t: Touch) => t.identifier === touchId)
    if (!stillTracking) {
      touchPanning = false
      touchId = null
    }
  }

  /** 绑定舞台元素与事件；元素变化/卸载时解绑 */
  const setupStageRef = (el: unknown) => {
    const next = (el as HTMLElement | null) || null
    if (next === stageEl) return

    if (stageEl) {
      stageEl.removeEventListener('mousedown', onMouseDown)
      stageEl.removeEventListener('wheel', handleWheel)
      stageEl.removeEventListener('touchstart', onTouchStart)
      stageEl.removeEventListener('touchmove', onTouchMove)
      stageEl.removeEventListener('touchend', onTouchEnd)
      stageEl.removeEventListener('touchcancel', onTouchEnd)
      if (resizeObserver) resizeObserver.unobserve(stageEl)
    }

    stageEl = next

    if (next) {
      next.addEventListener('mousedown', onMouseDown)
      next.addEventListener('wheel', handleWheel, { passive: false })
      next.addEventListener('touchstart', onTouchStart, { passive: true })
      next.addEventListener('touchmove', onTouchMove, { passive: false })
      next.addEventListener('touchend', onTouchEnd)
      next.addEventListener('touchcancel', onTouchEnd)
      if (typeof ResizeObserver !== 'undefined') {
        if (!resizeObserver) {
          resizeObserver = new ResizeObserver(() => recalcFit())
        }
        resizeObserver.observe(next)
      }
    }
  }

  /** img 加载后：按视口尺寸计算适配比例，图片初始即处于适应状态 */
  const onImgLoad = (e: Event) => {
    const img = e.target as HTMLImageElement
    if (img.naturalWidth <= 0 || !stageEl) return
    naturalW.value = img.naturalWidth
    naturalH.value = img.naturalHeight
    const next = computeFitPercent()
    if (next === null) return
    fitScale.value = next
    scale.value = next / 100
    offsetX.value = 0
    offsetY.value = 0
  }

  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return
    dragging = true
    dragStartX = e.clientX
    dragStartY = e.clientY
    dragOriginOffsetX = offsetX.value
    dragOriginOffsetY = offsetY.value
  }

  const onMouseMove = (e: MouseEvent) => {
    if (!dragging) return
    offsetX.value = dragOriginOffsetX + (e.clientX - dragStartX)
    offsetY.value = dragOriginOffsetY + (e.clientY - dragStartY)
  }

  const onMouseUp = () => {
    if (!dragging) return
    dragging = false
  }

  onMounted(() => {
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
    window.addEventListener('resize', recalcFit)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('mousemove', onMouseMove)
    document.removeEventListener('mouseup', onMouseUp)
    window.removeEventListener('resize', recalcFit)
    if (resizeObserver) {
      resizeObserver.disconnect()
      resizeObserver = null
    }
    if (stageEl) {
      stageEl.removeEventListener('mousedown', onMouseDown)
      stageEl.removeEventListener('wheel', handleWheel)
      stageEl.removeEventListener('touchstart', onTouchStart)
      stageEl.removeEventListener('touchmove', onTouchMove)
      stageEl.removeEventListener('touchend', onTouchEnd)
      stageEl.removeEventListener('touchcancel', onTouchEnd)
      stageEl = null
    }
  })

  const getTransformStyle = () => {
    const parts: string[] = []
    if (offsetX.value || offsetY.value) {
      parts.push(`translate(${offsetX.value}px, ${offsetY.value}px)`)
    }
    if (scale.value !== 1) {
      parts.push(`scale(${scale.value})`)
    }
    if (rotate.value) {
      parts.push(`rotate(${rotate.value}deg)`)
    }
    return parts.join(' ')
  }

  return {
    scale,
    rotate,
    offsetX,
    offsetY,
    fitScale,
    naturalW,
    naturalH,
    reset,
    applyZoom,
    fitToWindow,
    isFitActive,
    getTransformStyle,
    setupStageRef,
    onImgLoad,
  }
}
