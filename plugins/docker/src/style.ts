/**
 * 插件样式（注入到 <head>，随插件卸载移除）。
 *
 * 约定：所有类名以 `fmd-` 前缀避免与主应用/其他插件冲突；
 * 颜色一律走主应用主题令牌（--app-*），不写死色值，明暗主题自动适配。
 */
const STYLE_ID = 'fmd-style';

export const CSS = `
.fmd-page {
  height: 100vh;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px clamp(14px, 3vw, 32px) 0;
  overflow: hidden;
}

/* ============ 顶栏 ============ */
.fmd-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.fmd-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.fmd-logo {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 20px;
  color: var(--app-accent);
  background: var(--app-accent-bg);
  border: 1px solid var(--app-accent-border);
  box-shadow: var(--app-glow);
  flex: none;
}
.fmd-title {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
  min-width: 0;
}
.fmd-title h1 {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
  color: var(--app-text-bright);
  letter-spacing: .2px;
}
.fmd-title span {
  font-size: 12px;
  color: var(--app-text-dim);
}
.fmd-spacer { flex: 1 1 auto; }
.fmd-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fmd-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--app-accent);
  background: var(--app-accent-bg);
  border: 1px solid var(--app-accent-border);
  white-space: nowrap;
}
.fmd-status.is-down {
  color: #f56c6c;
  background: rgb(245 108 108 / 10%);
  border-color: rgb(245 108 108 / 35%);
}
.fmd-status i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 7px currentColor;
  flex: none;
}
.fmd-auto {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--app-text-dim);
  user-select: none;
}

/* ============ 主体 / Tab ============ */
.fmd-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.fmd-tabs {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.fmd-tabs > .el-tabs__header {
  margin: 0 0 12px;
  flex: none;
}
.fmd-tabs > .el-tabs__content {
  flex: 1 1 auto;
  min-height: 0;
}
.fmd-tabs .el-tab-pane {
  height: 100%;
  overflow: hidden;
}
.fmd-tab-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.fmd-tab-badge {
  min-width: 18px;
  padding: 0 5px;
  height: 17px;
  line-height: 17px;
  text-align: center;
  border-radius: 999px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--app-text-dim);
  background: var(--app-accent-bg);
  border: 1px solid var(--app-accent-border);
}
.fmd-pane {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 22px;
  box-sizing: border-box;
}

/* ============ 卡片 ============ */
.fmd-card {
  flex: none;
  padding: 16px;
  border-radius: 12px;
  background: var(--app-panel);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
}
.fmd-card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px;
  font-size: 13.5px;
  font-weight: 650;
  color: var(--app-text-bright);
}
.fmd-card-title .fmd-card-hint {
  margin-left: auto;
  font-size: 12px;
  font-weight: 400;
  color: var(--app-text-dim);
}

/* ============ 概览：统计块 ============ */
.fmd-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
  gap: 12px;
  flex: none;
}
.fmd-stat {
  position: relative;
  overflow: hidden;
  padding: 13px 15px;
  border-radius: 12px;
  background: var(--app-panel);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.fmd-stat::after {
  content: '';
  position: absolute;
  inset: auto -20% -60% auto;
  width: 120px;
  height: 120px;
  border-radius: 50%;
  background: var(--app-accent-bg);
  pointer-events: none;
}
.fmd-stat-head {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--app-text-dim);
}
.fmd-stat-value {
  font-size: 26px;
  font-weight: 650;
  line-height: 1.15;
  color: var(--app-text-bright);
  font-variant-numeric: tabular-nums;
  letter-spacing: .5px;
}
.fmd-stat-value small {
  font-size: 12px;
  font-weight: 400;
  color: var(--app-text-dim);
  margin-left: 5px;
  letter-spacing: 0;
}
.fmd-stat-sub {
  font-size: 11.5px;
  color: var(--app-text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ============ 概览：状态分布条 ============ */
.fmd-dist {
  display: flex;
  height: 9px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--app-accent-bg);
  border: 1px solid var(--app-accent-border);
}
.fmd-dist-seg {
  height: 100%;
  transition: width .35s ease;
  min-width: 0;
}
.fmd-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-top: 11px;
  font-size: 12px;
  color: var(--app-text-dim);
}
.fmd-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.fmd-legend em {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  font-style: normal;
}
.fmd-legend b {
  color: var(--app-text-bright);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* ============ 键值网格 ============ */
.fmd-kv {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 13px 20px;
}
.fmd-kv-item { min-width: 0; }
.fmd-kv-label {
  font-size: 11.5px;
  color: var(--app-text-dim);
  margin-bottom: 3px;
}
.fmd-kv-value {
  font-size: 13px;
  color: var(--app-text-bright);
  word-break: break-word;
  line-height: 1.45;
}
.fmd-mono {
  font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 12px;
  letter-spacing: -.1px;
}
.fmd-dim { color: var(--app-text-dim); }

/* ============ 存储占用 ============ */
.fmd-usage-row {
  display: grid;
  grid-template-columns: 92px 1fr 150px;
  align-items: center;
  gap: 14px;
  padding: 9px 0;
  border-bottom: 1px dashed var(--app-border);
}
.fmd-usage-row:last-child { border-bottom: none; }
.fmd-usage-name {
  font-size: 13px;
  color: var(--app-text-bright);
  display: flex;
  align-items: center;
  gap: 6px;
}
.fmd-usage-name small {
  font-size: 11.5px;
  color: var(--app-text-dim);
}
.fmd-usage-meta {
  text-align: right;
  font-size: 12px;
  color: var(--app-text-dim);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.fmd-usage-meta b {
  color: var(--app-text-bright);
  font-weight: 600;
  margin-right: 8px;
}

/* ============ 工具栏 ============ */
.fmd-toolbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fmd-toolbar .fmd-search { width: 230px; }
.fmd-count {
  font-size: 12px;
  color: var(--app-text-dim);
  font-variant-numeric: tabular-nums;
}
.fmd-table-wrap {
  flex: 1 1 auto;
  min-height: 240px;
  border-radius: 12px;
  background: var(--app-panel);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
  padding: 4px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* ============ 表格骨架屏（仅首次加载） ============ */
.fmd-table-skeleton {
  flex: 1 1 auto;
  min-height: 240px;
  padding: 16px;
  border-radius: 12px;
  background: var(--app-panel);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-glow), var(--app-shadow);
  backdrop-filter: var(--app-blur);
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: hidden;
}
.fmd-skeleton-row { display: flex; gap: 20px; }
.fmd-skeleton-row.is-head { margin-bottom: 2px; }
.fmd-skeleton-bar {
  height: 12px;
  border-radius: 6px;
  background: linear-gradient(
    90deg,
    var(--app-accent-bg) 0%,
    var(--app-accent-border-light) 50%,
    var(--app-accent-bg) 100%
  );
  background-size: 220% 100%;
  animation: fmd-shimmer 1.4s ease-in-out infinite;
}
.fmd-skeleton-row.is-head .fmd-skeleton-bar {
  height: 10px;
  opacity: .8;
  animation-duration: 1.8s;
}
.fmd-skeleton-status {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--app-text-dim);
}
@keyframes fmd-shimmer {
  0% { background-position: 170% 0; }
  100% { background-position: -70% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .fmd-skeleton-bar { animation: none; }
}

/* Element Plus 表格：贴合主应用主题令牌 */
.fmd-table,
.fmd-table .el-table__inner-wrapper,
.fmd-table .el-table__body-wrapper,
.fmd-table table {
  background: transparent !important;
}
.fmd-table .el-table__inner-wrapper::before { display: none; }
.fmd-table .el-table__header th.el-table__cell {
  background: var(--app-table-header-bg) !important;
  color: var(--app-text-dim) !important;
  border-color: var(--app-table-cell-border) !important;
  font-weight: 600;
  font-size: 12px;
}
.fmd-table td.el-table__cell {
  border-color: var(--app-table-cell-border) !important;
  color: var(--app-text);
  font-size: 12.5px;
}
.fmd-table .el-table__body tr > td.el-table__cell { background: transparent !important; }
.fmd-table .el-table__body tr:hover > td.el-table__cell {
  background: var(--app-table-row-hover) !important;
}
.fmd-table .el-table__body tr.is-clickable { cursor: pointer; }
.fmd-table .el-table__empty-block { background: transparent; }
.fmd-table .el-table__empty-text { color: var(--app-text-dim); }
.fmd-table .cell { padding: 0 10px; }

/* 可点击排序的表头 */
.fmd-sort-th {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  user-select: none;
  color: inherit;
  transition: color .15s;
}
.fmd-sort-th:hover { color: var(--app-accent); }
.fmd-sort-th.is-active { color: var(--app-accent); font-weight: 650; }
.fmd-sort-icon {
  display: inline-flex;
  font-size: 12px;
  opacity: .38;
  transition: opacity .15s;
}
.fmd-sort-th:hover .fmd-sort-icon,
.fmd-sort-th.is-active .fmd-sort-icon { opacity: 1; }

/* ============ 单元内的展示件 ============ */
.fmd-primary {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--app-text-bright);
  font-weight: 550;
  min-width: 0;
}
.fmd-primary .fmd-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fmd-secondary {
  font-size: 11.5px;
  color: var(--app-text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fmd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.fmd-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0 6px;
  height: 19px;
  border-radius: 6px;
  font-size: 11px;
  line-height: 19px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: var(--app-accent);
  background: var(--app-accent-bg);
  border: 1px solid var(--app-accent-border);
  white-space: nowrap;
}
.fmd-chip.is-muted {
  color: var(--app-text-dim);
  background: transparent;
  border-color: var(--app-border);
}
.fmd-badge {
  display: inline-flex;
  align-items: center;
  height: 19px;
  padding: 0 6px;
  border-radius: 6px;
  font-size: 11px;
  line-height: 19px;
  color: var(--app-text-dim);
  background: var(--app-accent-bg-subtle);
  border: 1px solid var(--app-border);
  white-space: nowrap;
}
.fmd-meter {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 96px;
}
.fmd-meter .el-progress { flex: 1 1 auto; margin: 0; }
.fmd-meter span {
  font-size: 11px;
  color: var(--app-text-dim);
  font-variant-numeric: tabular-nums;
  min-width: 42px;
  text-align: right;
}
.fmd-meter.is-empty span { color: var(--app-text-dim); }

/* ============ 抽屉 ============ */
/* 主应用的主题会把 Element Plus 的背景变量置为透明，抽屉必须自己铺一层实底，
   否则内容会和背后的表格叠在一起。用「半透明面板色 + 页面底色」叠出可读的背景。 */
.fmd-drawer {
  background: linear-gradient(var(--app-panel), var(--app-panel)), var(--app-bg) !important;
  border-left: 1px solid var(--app-border);
  box-shadow: -12px 0 36px rgb(0 0 0 / 38%);
}
.fmd-drawer .el-drawer__header {
  margin-bottom: 0;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--app-border);
}
.fmd-drawer .el-drawer__title {
  color: var(--app-text-bright);
  font-size: 15px;
  font-weight: 650;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fmd-drawer .el-drawer__body {
  padding: 16px 20px 24px;
  overflow-y: auto;
  background: transparent;
}
.fmd-drawer .el-drawer__close-btn { color: var(--app-text-dim); }
.fmd-drawer .el-drawer__close-btn:hover { color: var(--app-accent); }
.fmd-drawer-section { margin-bottom: 20px; }
.fmd-drawer-section:last-child { margin-bottom: 0; }
.fmd-drawer-section h3 {
  margin: 0 0 10px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--app-text-dim);
  letter-spacing: .3px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.fmd-drawer-section h3::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--app-border);
}
.fmd-subtable {
  border: 1px solid var(--app-border);
  border-radius: 10px;
  overflow: hidden;
}
.fmd-logs {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--app-input-bg);
  border: 1px solid var(--app-border);
  color: var(--app-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 46vh;
  overflow: auto;
}
.fmd-env {
  margin: 0;
  padding: 12px 14px;
  max-height: 32vh;
  overflow: auto;
  border-radius: 10px;
  background: var(--app-input-bg);
  border: 1px solid var(--app-border);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--app-text);
  white-space: pre-wrap;
  word-break: break-all;
}
.fmd-inline-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.fmd-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  color: var(--app-text-dim);
  line-height: 1.6;
}

/* ============ 状态占位 ============ */
.fmd-state {
  flex: 1 1 auto;
  min-height: 240px;
  display: grid;
  place-items: center;
  padding: 28px;
  border-radius: 12px;
  background: var(--app-panel);
  border: 1px solid var(--app-border);
  backdrop-filter: var(--app-blur);
  text-align: center;
}
.fmd-state-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  max-width: 560px;
}
.fmd-state-icon {
  font-size: 34px;
  color: var(--app-text-dim);
  line-height: 1;
}
.fmd-state-title {
  font-size: 15px;
  font-weight: 650;
  color: var(--app-text-bright);
}
.fmd-state-desc {
  font-size: 12.5px;
  color: var(--app-text-dim);
  line-height: 1.65;
  word-break: break-word;
}

/* 滚动条 */
.fmd-pane::-webkit-scrollbar,
.fmd-logs::-webkit-scrollbar,
.fmd-env::-webkit-scrollbar { width: var(--app-scrollbar-width, 6px); height: 6px; }
.fmd-pane::-webkit-scrollbar-thumb,
.fmd-logs::-webkit-scrollbar-thumb,
.fmd-env::-webkit-scrollbar-thumb {
  background: var(--app-scrollbar-thumb);
  border-radius: 3px;
}
.fmd-pane::-webkit-scrollbar-thumb:hover,
.fmd-logs::-webkit-scrollbar-thumb:hover,
.fmd-env::-webkit-scrollbar-thumb:hover { background: var(--app-scrollbar-thumb-hover); }

@media (max-width: 720px) {
  .fmd-page { padding: 14px 12px 0; }
  .fmd-usage-row { grid-template-columns: 72px 1fr; }
  .fmd-usage-meta { grid-column: 1 / -1; text-align: left; }
  .fmd-toolbar .fmd-search { width: 100%; }
}
`;

export function injectStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function removeStyles(): void {
  if (typeof document === 'undefined') return;
  document.getElementById(STYLE_ID)?.remove();
}
