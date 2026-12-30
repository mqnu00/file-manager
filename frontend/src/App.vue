<template>
  <SciFiBackground v-show="isCyber" />
  <router-view />
  <ElevationDialog />
</template>

<script setup lang="ts">
import SciFiBackground from './components/SciFiBackground.vue'
import ElevationDialog from './components/dialogs/ElevationDialog.vue'
import { useTheme } from './composables/useTheme'

const { isCyber } = useTheme()
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html {
  height: 100%;

  /* stylelint-disable-next-line property-no-vendor-prefix */
  -webkit-text-size-adjust: 100%;
}

body {
  font-family:
    'Segoe UI',
    -apple-system,
    BlinkMacSystemFont,
    'Helvetica Neue',
    Arial,
    sans-serif;
  background: var(--app-bg);
  color: var(--app-text);
  overflow: hidden;
}

#app {
  width: 100%;
  height: 100vh;

  /* 移动端浏览器地址栏/工具栏会动态改变视口高度，dvh 避免底部被裁切 */
  height: 100dvh;
  position: relative;
  z-index: 1;
}

:root {
  /* 原生控件（媒体播放条/表单/滚动条）跟随浅色主题 */
  color-scheme: light;

  --app-bg: #f5f7fa;
  --app-panel: #fff;
  --app-panel-solid: #fff;

  /* 面板复刻背景：悬浮面板（如设置页吸底操作栏）用，需覆盖滚动经过的内容，
     且尽量复刻卡片表面观感。默认取 --app-panel；带背景图的主题（如 miku）
     应覆盖为「视口坐标重铺背景 + 暗色叠加」的完整 background 简写 */
  --app-panel-replica: var(--app-panel);
  --app-border: #e4e7ed;
  --app-shadow: 0 2px 8px rgb(0 0 0 / 6%);
  --app-glow: none;
  --app-text: #606266;
  --app-text-dim: #909399;
  --app-text-bright: #303133;
  --app-accent: #409eff;
  --app-accent-bg: rgb(64 158 255 / 4%);
  --app-accent-bg-hover: rgb(64 158 255 / 8%);
  --app-accent-bg-subtle: rgb(64 158 255 / 4%);
  --app-accent-border: rgb(64 158 255 / 20%);
  --app-accent-border-light: rgb(64 158 255 / 15%);
  --app-input-bg: #fff;
  --app-table-header-bg: #f5f7fa;
  --app-table-header-border: #ebeef5;
  --app-table-row-hover: #f5f7fa;
  --app-table-cell-border: #ebeef5;
  --app-blur: none;
  --app-text-shadow: none;
  --app-text-glow: none;
  --app-text-glow-hover: none;
  --app-checkbox-border: #dcdfe6;
  --app-checkbox-shadow: none;
  --app-mask-bg: rgb(255 255 255 / 70%);
  --app-select-caret: #c0c4cc;
  --app-scrollbar-width: 6px;
  --app-scrollbar-track: transparent;
  --app-scrollbar-thumb: #c0c4cc;
  --app-scrollbar-thumb-hover: #909399;
}

html.cyber {
  /* 原生控件（媒体播放条/表单/Chromium PDF 查看器）自动切暗色 */
  color-scheme: dark;

  --app-bg: #060b1a;
  --app-panel: rgb(10 18 40 / 35%);
  --app-panel-solid: rgb(10 18 40 / 60%);
  --app-panel-replica: var(--app-panel);
  --app-border: rgb(0 240 255 / 20%);
  --app-shadow: none;
  --app-glow: 0 0 12px rgb(0 240 255 / 30%);
  --app-text: #e0e8ff;
  --app-text-dim: #6a7a99;
  --app-text-bright: #f0f4ff;
  --app-accent: #00f0ff;
  --app-accent-bg: rgb(0 240 255 / 6%);
  --app-accent-bg-hover: rgb(0 240 255 / 8%);
  --app-accent-bg-subtle: rgb(0 240 255 / 6%);
  --app-accent-border: rgb(0 240 255 / 20%);
  --app-accent-border-light: rgb(0 240 255 / 15%);
  --app-input-bg: rgb(6 11 26 / 50%);
  --app-table-header-bg: rgb(0 240 255 / 6%);
  --app-table-header-border: rgb(0 240 255 / 20%);
  --app-table-row-hover: rgb(0 240 255 / 6%);
  --app-table-cell-border: rgb(0 240 255 / 6%);
  --app-blur: blur(6px);
  --app-text-shadow: 0 0 6px rgb(0 240 255 / 40%);
  --app-text-glow: 0 0 4px rgb(0 240 255 / 30%);
  --app-text-glow-hover: 0 0 10px rgb(0 240 255 / 60%);
  --app-checkbox-border: rgb(0 240 255 / 30%);
  --app-checkbox-shadow: 0 0 6px rgb(0 240 255 / 50%);
  --app-mask-bg: rgb(6 11 26 / 70%);
  --app-select-caret: #00f0ff;
  --app-scrollbar-width: 6px;
  --app-scrollbar-track: rgb(6 11 26 / 50%);
  --app-scrollbar-thumb: rgb(0 240 255 / 25%);
  --app-scrollbar-thumb-hover: rgb(0 240 255 / 40%);

  /* Element Plus 主题变量覆盖 */
  --el-color-primary-light-9: rgb(0 240 255 / 10%);
}

html.cyber .el-dialog {
  --el-dialog-bg-color: var(--app-panel-solid);
  --el-dialog-box-shadow: var(--app-glow), 0 8px 32px rgb(0 0 0 / 40%);

  background: var(--app-panel-solid) !important;
  border: 1px solid var(--app-border) !important;
  border-radius: 12px !important;
  backdrop-filter: blur(8px);
}

html.cyber .el-dialog__header {
  border-bottom: 1px solid var(--app-border) !important;
  padding: 16px 20px !important;
}

html.cyber .el-dialog__title {
  color: var(--app-accent) !important;
  font-weight: 600 !important;
  text-shadow: 0 0 8px rgb(0 240 255 / 30%);
}

html.cyber .el-dialog__body {
  color: var(--app-text) !important;
  padding: 20px !important;
}

html.cyber .el-dialog__footer {
  border-top: 1px solid var(--app-border) !important;
  padding: 12px 20px !important;
}

html.cyber .el-dialog__headerbtn .el-dialog__close {
  color: var(--app-text-dim) !important;
}

html.cyber .el-dialog__headerbtn .el-dialog__close:hover {
  color: var(--app-accent) !important;
}

html.cyber .el-button {
  --el-button-text-color: var(--app-accent);
  --el-button-bg-color: transparent;
  --el-button-border-color: var(--app-border);
  --el-button-hover-text-color: var(--app-accent);
  --el-button-hover-bg-color: rgb(0 240 255 / 8%);
  --el-button-hover-border-color: var(--app-accent);
  --el-button-active-text-color: var(--app-accent);
  --el-button-active-bg-color: rgb(0 240 255 / 12%);
  --el-button-active-border-color: var(--app-accent);

  border-radius: 6px !important;
  font-weight: 500 !important;
}

html.cyber .el-button--default {
  background: transparent !important;
  border-color: var(--app-border) !important;
  color: var(--app-accent) !important;
}

html.cyber .el-button--default:hover {
  border-color: var(--app-accent) !important;
  box-shadow: 0 0 10px rgb(0 240 255 / 20%);
}

html.cyber .el-button--primary {
  --el-button-bg-color: rgb(0 240 255 / 15%);
  --el-button-border-color: var(--app-accent);
  --el-button-text-color: var(--app-accent);
  --el-button-hover-bg-color: rgb(0 240 255 / 25%);
  --el-button-hover-border-color: var(--app-accent);

  background: rgb(0 240 255 / 15%) !important;
  border-color: var(--app-accent) !important;
  color: var(--app-accent) !important;
}

html.cyber .el-button--primary:hover {
  box-shadow: 0 0 16px rgb(0 240 255 / 30%);
}

html.cyber .el-button--success {
  --el-button-bg-color: rgb(0 255 100 / 12%);
  --el-button-border-color: rgb(0 255 100 / 40%);

  background: rgb(0 255 100 / 12%) !important;
  border-color: rgb(0 255 100 / 40%) !important;
  color: #00ff64 !important;
}

html.cyber .el-button--danger {
  --el-button-bg-color: rgb(255 0 80 / 12%);
  --el-button-border-color: rgb(255 0 80 / 40%);

  background: rgb(255 0 80 / 12%) !important;
  border-color: rgb(255 0 80 / 40%) !important;
  color: #f36 !important;
}

html.cyber .el-button--danger:hover {
  box-shadow: 0 0 12px rgb(255 0 80 / 25%);
}

html.cyber .el-button--warning {
  --el-button-bg-color: rgb(255 160 0 / 12%);
  --el-button-border-color: rgb(255 160 0 / 40%);

  background: rgb(255 160 0 / 12%) !important;
  border-color: rgb(255 160 0 / 40%) !important;
  color: #ffa000 !important;
}

html.cyber .el-input__wrapper {
  background: var(--app-input-bg) !important;
  border: 1px solid var(--app-border) !important;
  box-shadow: none !important;
  border-radius: 6px !important;
}

html.cyber .el-input__wrapper:hover {
  border-color: rgb(0 240 255 / 40%) !important;
}

html.cyber .el-input__inner {
  color: var(--app-text-bright) !important;
}

html.cyber .el-input__inner::placeholder {
  color: var(--app-text-dim) !important;
}

html.cyber .el-message {
  background: var(--app-panel-solid) !important;
  border: 1px solid var(--app-border) !important;
  border-radius: 8px !important;
  backdrop-filter: blur(8px);
}

html.cyber .el-message--success {
  --el-message-bg-color: rgb(0 255 100 / 10%);
  --el-message-border-color: rgb(0 255 100 / 30%);
  --el-message-text-color: #00ff64;
}

html.cyber .el-message--warning {
  --el-message-bg-color: rgb(255 160 0 / 10%);
  --el-message-border-color: rgb(255 160 0 / 30%);
  --el-message-text-color: #ffa000;
}

html.cyber .el-message--error {
  --el-message-bg-color: rgb(255 0 80 / 10%);
  --el-message-border-color: rgb(255 0 80 / 30%);
  --el-message-text-color: #f36;
}

html.cyber .el-message--info {
  --el-message-bg-color: rgb(0 240 255 / 8%);
  --el-message-border-color: var(--app-border);
  --el-message-text-color: var(--app-text);
}

html.cyber .el-message-box {
  background: var(--app-panel-solid) !important;
  border: 1px solid var(--app-border) !important;
  border-radius: 12px !important;
  backdrop-filter: blur(8px);
}

html.cyber .el-message-box__title {
  color: var(--app-accent) !important;
}

html.cyber .el-message-box__message {
  color: var(--app-text) !important;
}

html.cyber .el-message-box__headerbtn .el-message-box__close {
  color: var(--app-text-dim) !important;
}

html.cyber .el-progress-bar__outer {
  background: rgb(0 240 255 / 6%) !important;
  border-radius: 4px !important;
}

html.cyber .el-progress-bar__inner {
  background: linear-gradient(90deg, var(--app-accent), #35f) !important;
  border-radius: 4px !important;
  box-shadow: 0 0 8px rgb(0 240 255 / 40%);
}

html.cyber .el-tree {
  background: transparent !important;
  color: var(--app-text) !important;
}

html.cyber .el-tree-node__content:hover {
  background: var(--app-accent-bg-hover) !important;
}

html.cyber .el-tree-node:focus > .el-tree-node__content {
  background-color: var(--app-accent-bg-hover) !important;
}

html.cyber .el-tree--highlight-current .el-tree-node.is-current > .el-tree-node__content {
  background: var(--app-accent-bg-hover) !important;
  color: var(--app-accent) !important;
}

html.cyber .el-tree-node__expand-icon {
  color: var(--app-text-dim) !important;
}

html.cyber .el-tree-node__expand-icon.is-leaf {
  color: transparent !important;
}

/* el-select 触发器 */
html.cyber .el-select__wrapper {
  background: var(--app-input-bg) !important;
  box-shadow: 0 0 0 1px var(--app-border) inset !important;
}

html.cyber .el-select__wrapper:hover {
  box-shadow: 0 0 0 1px rgb(0 240 255 / 40%) inset !important;
}

html.cyber .el-select__wrapper.is-focused {
  box-shadow: 0 0 0 1px var(--app-accent) inset !important;
}

/* el-select 内容文字 */
html.cyber .el-select__placeholder {
  color: var(--app-text-bright) !important;
}

html.cyber .el-select__selected-item {
  color: var(--app-text-bright) !important;
}

html.cyber .el-select__caret {
  color: var(--app-accent) !important;
}

/* el-select 下拉菜单 */
html.cyber .el-select-dropdown {
  background: var(--app-panel-solid) !important;
  border: 1px solid var(--app-border) !important;
  backdrop-filter: blur(8px);
}

html.cyber .el-select-dropdown__item {
  color: var(--app-text) !important;
}

html.cyber .el-select-dropdown__item.is-hovering {
  background: var(--app-accent-bg-hover) !important;
  color: var(--app-accent) !important;
}

html.cyber .el-select-dropdown__item.is-selected {
  color: var(--app-accent) !important;
  font-weight: 600;
}

html.cyber .el-loading-spinner .circular {
  color: var(--app-accent) !important;
}

html.cyber .el-loading-spinner .el-loading-text {
  color: var(--app-text) !important;
}

html.cyber ::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

html.cyber ::-webkit-scrollbar-track {
  background: rgb(6 11 26 / 50%);
  border-radius: 3px;
}

html.cyber ::-webkit-scrollbar-thumb {
  background: rgb(0 240 255 / 25%);
  border-radius: 3px;
}

html.cyber ::-webkit-scrollbar-thumb:hover {
  background: rgb(0 240 255 / 40%);
}

/* el-card - 系统信息卡片 */
html.cyber .el-card {
  --el-card-bg-color: var(--app-panel-solid);

  background: var(--app-panel-solid) !important;
  border: 1px solid var(--app-border) !important;
}

/* el-divider - 分割线 */
html.cyber .el-divider {
  border-color: var(--app-border) !important;
}

html.cyber .el-divider__text {
  background: var(--app-panel-solid) !important;
  color: var(--app-text-dim) !important;
}

/* el-input-number - 数字输入框 */
html.cyber .el-input-number .el-input-number__decrease,
html.cyber .el-input-number .el-input-number__increase {
  background: var(--app-input-bg) !important;
  border-color: var(--app-border) !important;
  color: var(--app-text) !important;
}

html.cyber .el-input-number .el-input-number__decrease:hover,
html.cyber .el-input-number .el-input-number__increase:hover {
  color: var(--app-accent) !important;
}

/* el-tag - 标签 */
html.cyber .el-tag--danger {
  --el-tag-bg-color: rgb(255 0 80 / 12%);
  --el-tag-border-color: rgb(255 0 80 / 40%);
  --el-tag-text-color: #f36;
}

html.cyber .el-tag--info {
  --el-tag-bg-color: rgb(0 240 255 / 10%);
  --el-tag-border-color: rgb(0 240 255 / 30%);
  --el-tag-text-color: var(--app-accent);
}

html.cyber .el-tag--warning {
  --el-tag-bg-color: rgb(255 165 0 / 12%);
  --el-tag-border-color: rgb(255 165 0 / 40%);
  --el-tag-text-color: #ffa500;
}

/* el-pagination */
html.cyber .el-pagination {
  --el-pagination-bg-color: transparent;
  --el-pagination-text-color: var(--app-text);
  --el-pagination-button-bg-color: var(--app-panel-solid);
  --el-pagination-button-color: var(--app-text);
  --el-pagination-hover-color: var(--app-accent);
}

html.cyber .el-pagination .el-pager li {
  background: var(--app-panel-solid) !important;
  color: var(--app-text) !important;
  border: 1px solid var(--app-border) !important;
}

html.cyber .el-pagination .el-pager li.is-active {
  background: var(--app-accent-bg) !important;
  color: var(--app-accent) !important;
  border-color: var(--app-accent) !important;
}

html.cyber .el-pagination .btn-prev,
html.cyber .el-pagination .btn-next {
  background: var(--app-panel-solid) !important;
  color: var(--app-text) !important;
  border: 1px solid var(--app-border) !important;
}

/* el-table */
html.cyber .el-table {
  --el-table-bg-color: transparent;
  --el-table-tr-bg-color: transparent;
  --el-table-header-bg-color: var(--app-panel-solid);
  --el-table-header-text-color: var(--app-text);
  --el-table-text-color: var(--app-text);
  --el-table-border-color: var(--app-border);
  --el-table-row-hover-bg-color: var(--app-accent-bg);
  --el-table-current-row-bg-color: var(--app-accent-bg);
  --el-table-expanded-cell-bg-color: transparent;
}

html.cyber .el-table th.el-table__cell {
  background: var(--app-panel-solid) !important;
  color: var(--app-text) !important;
  border-bottom-color: var(--app-border) !important;
}

html.cyber .el-table td.el-table__cell {
  border-bottom-color: var(--app-border) !important;
}

html.cyber .el-table--striped .el-table__body tr.el-table__row--striped td.el-table__cell {
  background: rgb(10 18 40 / 50%) !important;
}

html.cyber .el-table__empty-text {
  color: var(--app-text-dim) !important;
}

/* el-table 选中行 */
html.cyber .el-table__row.current > td {
  background: var(--app-accent-bg) !important;
}

html.cyber .el-table__row.current > td .cell {
  color: var(--app-accent) !important;
}

/* el-loading mask - 全局加载遮罩 */
html.cyber .el-loading-mask {
  background: var(--app-mask-bg) !important;
}

/* el-form-item - 表单标签 */
html.cyber .el-form-item__label {
  color: var(--app-text) !important;
}

/* el-button text - 文字按钮 */
html.cyber .el-button--text {
  color: var(--app-accent) !important;
}

html.cyber .el-button--text:hover {
  color: var(--app-accent) !important;
  text-shadow: var(--app-text-glow-hover);
}

html.cyber .el-button.is-text:not(.is-disabled):hover {
  background-color: var(--app-accent-bg-hover) !important;
}

/* 浏览器自动填充密码背景覆盖 */
html.cyber input:-webkit-autofill,
html.cyber input:-webkit-autofill:hover,
html.cyber input:-webkit-autofill:focus {
  box-shadow: 0 0 0 1000px var(--app-input-bg) inset !important;
  -webkit-text-fill-color: var(--app-text-bright) !important;
  transition: background-color 5000s ease-in-out 0s;
}

/* ============================ 移动端适配 ============================ */

/* 断点与 composables/useMobile.ts 的 MOBILE_BREAKPOINT 保持一致 */
@media (width <= 768px) {
  html,
  body {
    overscroll-behavior: none;
  }

  /* 触控目标放大：Element Plus 默认 small 尺寸仅 24px 高，手指难以点中 */
  .el-button {
    min-width: 40px;
    min-height: 40px;
  }

  .el-button--small {
    padding: 8px 12px;
  }

  .el-input__wrapper,
  .el-select__wrapper {
    min-height: 40px;
  }

  .el-input__inner,
  .el-textarea__inner {
    /* 16px 可避免 iOS Safari 聚焦输入框时自动放大页面 */
    font-size: 16px;
  }

  .el-checkbox {
    min-height: 36px;
  }

  .el-dropdown-menu__item {
    min-height: 40px;
    line-height: 40px;
  }

  .el-select-dropdown__item {
    height: 40px;
    line-height: 40px;
  }

  .el-tree-node__content {
    height: 38px;
  }

  .el-pagination {
    flex-wrap: wrap;
    row-gap: 8px;
    justify-content: center;
  }

  /* 对话框/弹窗/提示：宽度收窄到视口内，避免 300px/500px 固定宽度溢出 */
  .el-dialog {
    width: calc(100vw - 24px) !important;
    max-width: calc(100vw - 24px) !important;
    margin: 12px auto !important;
  }

  .el-dialog__header {
    padding: 16px 16px 8px;
  }

  .el-dialog__body {
    padding: 12px 16px;
  }

  .el-dialog__footer {
    padding: 12px 16px;
  }

  .el-message-box {
    width: calc(100vw - 32px) !important;
    max-width: calc(100vw - 32px) !important;
  }

  .el-message {
    width: calc(100vw - 24px) !important;
    max-width: calc(100vw - 24px) !important;
    min-width: 0 !important;
  }

  .search-popover-popper {
    max-width: calc(100vw - 24px) !important;
  }
}
</style>
