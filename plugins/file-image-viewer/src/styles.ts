/**
 * file-image-viewer 样式注入
 */

import { STYLE_ID } from './constants'

const CSS = `
.fiv-viewer { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.fiv-bar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
.fiv-bar .el-button { margin-left: 0; }
.fiv-bar .el-tag { flex: none; }
.fiv-zoom-info { color: var(--app-text-dim); font-size: 12px; min-width: 70px; text-align: center; }
.fiv-meta { color: var(--app-text-dim); font-size: 12px; white-space: nowrap; }
.fiv-loading { color: var(--app-text-dim); }
.fiv-stage {
  flex: 1; min-height: 0; overflow: hidden; display: flex;
  align-items: center; justify-content: center;
  padding: 12px; border: 1px solid var(--app-border); border-radius: 6px;
  position: relative;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  overscroll-behavior: contain;
}
.fiv-stage-draggable {
  cursor: grab;
}
.fiv-stage-draggable:active {
  cursor: grabbing;
}
.fiv-zoom {
  transform-origin: center center;
  max-width: none;
  max-height: none;
  object-fit: contain;
  will-change: transform;
  -webkit-user-drag: none;
}
.fiv-gallery {
  display: flex; flex-wrap: wrap; gap: 12px; padding: 4px; justify-content: flex-start;
}
.fiv-thumb-wrap {
  width: 96px; cursor: pointer; border: 2px solid transparent; border-radius: 6px;
  padding: 4px; text-align: center; box-sizing: border-box;
}
.fiv-thumb-wrap:hover { border-color: var(--app-accent); }
.fiv-thumb-wrap.is-active { border-color: var(--app-accent); background: var(--app-accent-bg); }
/* 缩略图填满 wrap 内容盒（96px - 边框2*2 - 内边距4*2 = 84px），width:100% + aspect-ratio 保持方形，
   避免固定宽高溢出遮住 wrap 的边框（尤其右侧） */
.fiv-thumb {
  width: 100%; aspect-ratio: 1 / 1; object-fit: cover; border-radius: 4px;
  display: block; background: #000; box-sizing: border-box;
}
.fiv-thumb-broken {
  display: flex; align-items: center; justify-content: center;
  color: var(--app-text-dim); background: var(--app-table-header-bg); font-size: 12px;
}
.fiv-thumb-name {
  display: block; max-width: 84px; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; font-size: 12px; color: var(--app-text-dim); margin-top: 4px;
}
.fiv-gallery-footer {
  display: flex; justify-content: center; margin-top: 12px;
  padding-top: 10px; border-top: 1px solid var(--app-border);
}
.fiv-gallery-empty { color: var(--app-text-dim); padding: 24px; text-align: center; }

/* ==================== 全屏查看层（灯箱） ==================== */
.fiv-lightbox {
  position: fixed; inset: 0; z-index: 4000;
  width: 100vw; height: 100vh; height: 100dvh;
  display: flex; flex-direction: column;
  background: #05070c;
  color: #fff;
  overflow: hidden;
  box-sizing: border-box;
  touch-action: none;
  overscroll-behavior: contain;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.fiv-lb-top {
  flex: none; position: relative; z-index: 2;
  display: flex; align-items: center; gap: 12px;
  padding: calc(10px + env(safe-area-inset-top)) calc(14px + env(safe-area-inset-right)) 10px
    calc(16px + env(safe-area-inset-left));
  background: linear-gradient(180deg, rgb(0 0 0 / 55%) 0%, rgb(0 0 0 / 0%) 100%);
}
.fiv-lb-name {
  flex: 1; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 14px; color: rgb(255 255 255 / 90%);
}
.fiv-lb-count {
  flex: none; font-size: 13px; color: rgb(255 255 255 / 72%);
  font-variant-numeric: tabular-nums;
}
.fiv-lb-close {
  flex: none; width: 40px; height: 40px; padding: 0;
  display: inline-flex; align-items: center; justify-content: center;
  border: none; border-radius: 50%;
  background: rgb(255 255 255 / 12%); color: #fff;
  font-family: inherit; font-size: 18px; line-height: 1; cursor: pointer;
  transition: background-color 0.15s ease;
}
.fiv-lb-close:hover { background: rgb(255 255 255 / 24%); }
.fiv-lb-stage {
  flex: 1; min-height: 0; min-width: 0; position: relative; z-index: 1;
  display: flex; align-items: center; justify-content: center;
  padding: 8px calc(16px + env(safe-area-inset-right)) 48px calc(16px + env(safe-area-inset-left));
}
.fiv-lb-stage.is-zoomed { cursor: grab; }
.fiv-lb-stage.is-zoomed:active { cursor: grabbing; }
.fiv-lb-img {
  max-width: 100%; max-height: 100%; width: auto; height: auto;
  object-fit: contain; display: block;
  pointer-events: none;
  -webkit-user-drag: none;
  transform-origin: center center;
  will-change: transform;
  animation: fiv-lb-in 0.18s ease-out;
}
.fiv-lb-controls {
  position: absolute; left: 50%; bottom: calc(40px + env(safe-area-inset-bottom)); z-index: 3;
  display: flex; align-items: center; gap: 2px; padding: 4px;
  border: 1px solid rgb(255 255 255 / 16%); border-radius: 999px;
  background: rgb(0 0 0 / 55%); transform: translateX(-50%);
}
.fiv-lb-ctl-btn {
  min-width: 40px; height: 40px; padding: 0 10px;
  display: inline-flex; align-items: center; justify-content: center;
  border: none; border-radius: 999px;
  background: transparent; color: #fff;
  font-family: inherit; font-size: 16px; line-height: 1; cursor: pointer;
}
.fiv-lb-ctl-btn:hover:not(:disabled) { background: rgb(255 255 255 / 14%); }
.fiv-lb-ctl-btn:disabled { cursor: default; opacity: 0.35; }
.fiv-lb-percent {
  min-width: 64px; font-size: 13px; font-variant-numeric: tabular-nums;
}
.fiv-lb-message {
  flex: 1; min-height: 0; position: relative; z-index: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 14px; padding: 24px 20px 48px;
  color: rgb(255 255 255 / 78%); font-size: 14px; text-align: center;
}
.fiv-lb-error { color: #ff9a9a; max-width: 80%; line-height: 1.6; }
.fiv-lb-btn {
  padding: 8px 22px; border: 1px solid rgb(255 255 255 / 35%); border-radius: 6px;
  background: rgb(255 255 255 / 10%); color: #fff;
  font-family: inherit; font-size: 14px; cursor: pointer;
}
.fiv-lb-btn:hover { background: rgb(255 255 255 / 20%); }
.fiv-spinner {
  width: 30px; height: 30px; border-radius: 50%;
  border: 3px solid rgb(255 255 255 / 20%); border-top-color: #fff;
  animation: fiv-spin 0.8s linear infinite;
}
.fiv-lb-arrow {
  position: absolute; top: 50%; transform: translateY(-50%); z-index: 3;
  width: 46px; height: 64px; padding: 0;
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid rgb(255 255 255 / 16%); border-radius: 8px;
  background: rgb(0 0 0 / 35%); color: #fff;
  font-family: inherit; font-size: 36px; line-height: 1; cursor: pointer;
  opacity: 0.62;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}
.fiv-lb-arrow:hover:not(:disabled) { opacity: 1; background: rgb(255 255 255 / 18%); }
.fiv-lb-arrow:disabled { opacity: 0.16; cursor: default; }
.fiv-lb-arrow-prev { left: calc(12px + env(safe-area-inset-left)); }
.fiv-lb-arrow-next { right: calc(12px + env(safe-area-inset-right)); }
.fiv-lb-hint {
  position: absolute; left: 50%; transform: translateX(-50%); z-index: 2;
  bottom: calc(10px + env(safe-area-inset-bottom));
  max-width: 92vw; padding: 5px 12px; border-radius: 999px;
  background: rgb(0 0 0 / 38%); color: rgb(255 255 255 / 62%);
  font-size: 12px; line-height: 1.4; white-space: nowrap;
  pointer-events: none;
}
.fiv-lb-hint-touch { display: none; }
.fiv-lb-close:focus-visible,
.fiv-lb-arrow:focus-visible,
.fiv-lb-btn:focus-visible,
.fiv-lb-ctl-btn:focus-visible {
  outline: 2px solid #fff; outline-offset: 2px;
}
@keyframes fiv-lb-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes fiv-spin {
  to { transform: rotate(360deg); }
}

/* ==================== 移动端适配 ==================== */
/* 窄屏与触屏设备（含横屏手机/平板）：工具栏紧凑化，保证单行/少行可点 */
@media (max-width: 640px), (hover: none) and (pointer: coarse) {
  .fiv-bar { gap: 6px; margin-bottom: 8px; }
  .fiv-bar .el-button { height: 32px; padding: 0 9px; font-size: 12px; }
  .fiv-bar .fiv-tag-name,
  .fiv-bar .fiv-meta,
  .fiv-bar .fiv-zoom-info { display: none; }
  .fiv-bar .fiv-tag-count { height: 24px; padding: 0 6px; font-size: 12px; }
}
@media (max-width: 640px) {
  .fiv-stage { padding: 6px; border-radius: 4px; }
  .fiv-lb-top { gap: 8px; padding: calc(8px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) 8px
    calc(12px + env(safe-area-inset-left)); }
  .fiv-lb-name { font-size: 13px; }
  .fiv-lb-close { width: 36px; height: 36px; font-size: 16px; }
  .fiv-lb-stage { padding: 4px calc(4px + env(safe-area-inset-right)) 42px calc(4px + env(safe-area-inset-left)); }
  .fiv-lb-controls { bottom: calc(36px + env(safe-area-inset-bottom)); }
  .fiv-lb-hint { font-size: 11px; padding: 4px 10px; }
}

/* 触屏设备：隐藏占位的左右箭头（整屏点击两侧即可翻页），提示改为滑动文案 */
@media (hover: none), (pointer: coarse) {
  .fiv-lb-arrow { display: none; }
  .fiv-lb-hint-desktop { display: none; }
  .fiv-lb-hint-touch { display: inline; }
}

@media (prefers-reduced-motion: reduce) {
  .fiv-lb-img { animation: none; }
  .fiv-spinner { animation-duration: 1.6s; }
}
`

/** 注入 <style>（幂等，按 STYLE_ID 防重） */
export function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
}
