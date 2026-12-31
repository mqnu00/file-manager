/**
 * 全屏查看层（灯箱）渲染：只组装视图节点。
 * 通过 Teleport 挂到 body，确保覆盖整个视口不受查看页滚动容器影响。
 */

import type { FrontendPluginContext } from '@mqn00/file-manager/plugin/frontend'
import type { ViewerVM } from '../types'
import { ZOOM_STEP } from '../constants'
import { LIGHTBOX_MAX_SCALE, LIGHTBOX_MIN_SCALE } from '../zoom'

export function renderLightbox(ctx: FrontendPluginContext, vm: ViewerVM) {
  const { h, Teleport } = ctx.Vue
  const api = ctx.api.fileIO
  const lb = vm.lightbox
  const total = vm.nav.images.value.length
  const idx = vm.nav.currentIndex.value
  const counter = total > 0 ? `${idx >= 0 ? idx + 1 : '–'} / ${total}` : ''

  const topbar = h('div', { class: 'fiv-lb-top', 'data-fiv-ctl': '' }, [
    h('span', { class: 'fiv-lb-name', title: vm.file.name }, vm.file.name),
    counter ? h('span', { class: 'fiv-lb-count', 'aria-live': 'polite' }, counter) : null,
    h(
      'button',
      {
        class: 'fiv-lb-close',
        type: 'button',
        title: '退出全屏 (Esc)',
        'aria-label': '退出全屏',
        'data-fiv-ctl': '',
        'data-fiv-lb-close': '',
        onClick: () => lb.closeLightbox(),
      },
      '✕'
    ),
  ])

  const loaded = !vm.source.error.value && !!vm.source.token.value
  const scale = lb.scale.value
  let body
  if (vm.source.error.value) {
    body = h('div', { class: 'fiv-lb-message' }, [
      h('div', { class: 'fiv-lb-error' }, vm.source.error.value),
      h(
        'button',
        {
          class: 'fiv-lb-btn',
          type: 'button',
          'data-fiv-ctl': '',
          onClick: () => lb.closeLightbox(),
        },
        '关闭'
      ),
    ])
  } else if (!vm.source.token.value) {
    body = h('div', { class: 'fiv-lb-message', role: 'status' }, [
      h('span', { class: 'fiv-spinner', 'aria-hidden': 'true' }),
      h('span', {}, '加载图片中…'),
    ])
  } else {
    body = h(
      'div',
      {
        ref: lb.setupStageRef,
        class: ['fiv-lb-stage', scale > 1.0001 ? 'is-zoomed' : ''],
      },
      [
        h('img', {
          key: vm.file.path,
          class: 'fiv-lb-img',
          src: api.streamUrl(vm.source.token.value),
          alt: vm.file.name,
          draggable: false,
          style: {
            transform: `translate3d(${lb.offsetX.value}px, ${lb.offsetY.value}px, 0) scale(${scale})`,
          },
          onLoad: lb.onImageLoad,
          onDragstart: (e: Event) => e.preventDefault(),
        }),
      ]
    )
  }

  const zoomControls = loaded
    ? h(
        'div',
        {
          class: 'fiv-lb-controls',
          'data-fiv-ctl': '',
          onClick: (e: MouseEvent) => e.stopPropagation(),
        },
        [
          h(
            'button',
            {
              class: 'fiv-lb-ctl-btn',
              type: 'button',
              title: '缩小 (-)',
              'aria-label': '缩小',
              disabled: scale <= LIGHTBOX_MIN_SCALE,
              onClick: () => lb.zoomBy(-ZOOM_STEP),
            },
            '−'
          ),
          h(
            'button',
            {
              class: 'fiv-lb-ctl-btn fiv-lb-percent',
              type: 'button',
              title: '重置缩放 (0)',
              'aria-label': '重置缩放',
              'data-fiv-lb-reset': '',
              onClick: () => lb.resetZoom(),
            },
            `${lb.scalePercent.value}%`
          ),
          h(
            'button',
            {
              class: 'fiv-lb-ctl-btn',
              type: 'button',
              title: '放大 (+)',
              'aria-label': '放大',
              disabled: scale >= LIGHTBOX_MAX_SCALE,
              onClick: () => lb.zoomBy(ZOOM_STEP),
            },
            '＋'
          ),
        ]
      )
    : null

  const arrow = (dir: 'prev' | 'next', disabled: boolean, label: string) =>
    h(
      'button',
      {
        class: `fiv-lb-arrow fiv-lb-arrow-${dir}`,
        type: 'button',
        disabled,
        title: label,
        'aria-label': label,
        'data-fiv-ctl': '',
        [`data-fiv-lb-${dir}`]: '',
        onClick: (e: MouseEvent) => {
          e.stopPropagation()
          if (dir === 'prev') vm.handlers.goPrev()
          else vm.handlers.goNext()
        },
      },
      dir === 'prev' ? '‹' : '›'
    )

  const hint = h('div', { class: 'fiv-lb-hint', 'aria-hidden': 'true' }, [
    h('span', { class: 'fiv-lb-hint-desktop' }, '滚轮缩放 · 点击两侧或 ← → 切换 · Esc 退出'),
    h('span', { class: 'fiv-lb-hint-touch' }, '双指缩放 · 左右滑动或点击两侧切换'),
  ])

  const overlay = h(
    'div',
    {
      ref: lb.setupOverlayRef,
      class: 'fiv-lightbox',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': `全屏查看 ${vm.file.name}`,
      'data-fiv-lightbox': '',
      onPointerdown: lb.onOverlayPointerDown,
      onContextmenu: (e: Event) => e.preventDefault(),
    },
    [
      topbar,
      body,
      zoomControls,
      arrow('prev', !vm.nav.canPrev.value, '上一张'),
      arrow('next', !vm.nav.canNext.value, '下一张'),
      hint,
    ]
  )

  if (typeof document !== 'undefined' && Teleport) {
    return h(Teleport, { to: 'body' }, [overlay])
  }
  return overlay
}
