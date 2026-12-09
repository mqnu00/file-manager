/**
 * 页面通用 UI 构件（render 函数实现）。
 *
 * 插件不能 import 主应用的 .vue 组件，也不能引入第三方 UI 库，
 * 因此这里用宿主注入的 ctx.Vue / ctx.ElementPlus 组装一份轻量工具箱：
 * 卡片、统计块、键值网格、表格、状态占位、进度条等。
 */
import type { FrontendPluginContext } from '@mqn00/file-manager/plugin/frontend';
import type { IconName } from './icons';
import type { SortOrder } from './sorter';

export interface ColumnDef {
  label: string;
  width?: number | string;
  minWidth?: number | string;
  align?: 'left' | 'center' | 'right';
  fixed?: boolean | 'left' | 'right';
  className?: string;
  /** 自定义表头（如可点击排序的表头） */
  header?: () => any;
  render: (row: any) => any;
}

export interface TableOptions {
  data: any[];
  columns: ColumnDef[];
  /** 行唯一键：字段名或取值函数（镜像同一 ID 可能有多个 tag，必须用组合键） */
  rowKey?: string | ((row: any) => string);
  /** 固定高度（数字为像素）：表头固定、表体内部滚动 */
  height?: number | string;
  maxHeight?: number | string;
  emptyText?: string;
  loading?: boolean;
  onRowClick?: (row: any) => void;
}

export type TagType = 'primary' | 'success' | 'info' | 'warning' | 'danger';

const STATE_TAGS: Record<string, { type: TagType; label: string }> = {
  running: { type: 'success', label: '运行中' },
  paused: { type: 'warning', label: '已暂停' },
  restarting: { type: 'warning', label: '重启中' },
  exited: { type: 'info', label: '已退出' },
  dead: { type: 'danger', label: '已失效' },
  created: { type: 'info', label: '已创建' },
  removing: { type: 'danger', label: '删除中' },
};

const HEALTH_TAGS: Record<string, { type: TagType; label: string }> = {
  healthy: { type: 'success', label: '健康' },
  unhealthy: { type: 'danger', label: '不健康' },
  starting: { type: 'warning', label: '检查中' },
};

export function createUi(ctx: FrontendPluginContext, iconFactory: (name: IconName) => any) {
  const { h, ref, onMounted, onUnmounted } = ctx.Vue;
  const EP = ctx.ElementPlus;
  const {
    ElTag,
    ElProgress,
    ElButton,
    ElTable,
    ElTableColumn,
    ElMessage,
    ElTooltip,
    ElSkeleton,
  } = EP;

  function bytes(value: number | null | undefined, fallback = '--'): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
    if (value <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    let size = value;
    let index = 0;
    while (size >= 1024 && index < units.length - 1) {
      size /= 1024;
      index += 1;
    }
    return `${size.toFixed(index === 0 || size >= 100 ? 0 : 1)} ${units[index]}`;
  }

  /** ISO 时间 → "3 小时前" / "2026-12-01 12:30" */
  function relative(iso: string | null | undefined): string {
    if (!iso) return '--';
    const ts = Date.parse(iso);
    if (Number.isNaN(ts)) return iso;
    const diff = Date.now() - ts;
    if (diff < 0) {
      // docker images 的 CreatedAt 时区标注与实际不符时会解析出「未来」时间，
      // 一天以内按「刚刚」处理，避免同一列里混排相对时间与绝对时间
      return diff > -86400_000 ? '刚刚' : formatDateTime(iso);
    }
    const seconds = Math.floor(diff / 1000);
    if (seconds < 45) return '刚刚';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟前`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} 小时前`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} 天前`;
    return formatDateTime(iso);
  }

  /** 相对时间；超过 30 天只给日期（表格列宽有限，避免换行） */
  function relativeShort(iso: string | null | undefined): string {
    if (!iso) return '--';
    const ts = Date.parse(iso);
    if (Number.isNaN(ts)) return iso;
    if (Date.now() - ts < 30 * 86400_000) return relative(iso);
    const date = new Date(ts);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '--';
    const ts = Date.parse(iso);
    if (Number.isNaN(ts)) return iso;
    const date = new Date(ts);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  /**
   * 让表格恰好填满容器：实测容器高度后交给 ElTable 的 `height`。
   *
   * 之前用 `window.innerHeight - 常量` 估算 max-height，只要估算值小于容器真实高度，
   * 卡片底部就会空出一条（反之则出现「卡片滚动 + 表格内滚动」双重滚动）。
   * 这里改用 ResizeObserver 实测，列宽/主题/缩放/窗口变化都会自动跟随。
   */
  function useTableHeight(): { height: any; bind: (el: any) => void } {
    const height = ref(0);
    let observer: ResizeObserver | null = null;
    let onResize: (() => void) | null = null;

    const measure = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const padding =
        (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
      const available = Math.round(rect.height - padding);
      height.value = available > 0 ? available : 0;
    };

    const bind = (el: any) => {
      observer?.disconnect();
      observer = null;
      if (onResize) {
        window.removeEventListener('resize', onResize);
        onResize = null;
      }
      if (!el) return;

      // 先同步量一次，避免首帧出现「表格撑满整页」的闪烁
      measure(el);

      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => measure(el));
        observer.observe(el);
      }
      onResize = () => measure(el);
      window.addEventListener('resize', onResize);
    };

    onUnmounted(() => {
      observer?.disconnect();
      if (onResize) window.removeEventListener('resize', onResize);
    });

    return { height, bind };
  }

  /** 视口高度 → 抽屉内小表格的 max-height（抽屉自身滚动，无需精确测量） */
  function tableHeight(): any {
    const compute = () => Math.max(240, window.innerHeight - 252);
    const height = ref(compute());
    onMounted(() => {
      const onResize = () => {
        height.value = compute();
      };
      window.addEventListener('resize', onResize);
      onUnmounted(() => window.removeEventListener('resize', onResize));
    });
    return height;
  }

  function icon(name: IconName, size?: string): any {
    return h(iconFactory(name), size ? { style: { fontSize: size } } : null);
  }

  function statCard(options: {
    label: string;
    value: string | number;
    unit?: string;
    sub?: string;
    icon?: IconName;
  }): any {
    return h('div', { class: 'fmd-stat' }, [
      h('div', { class: 'fmd-stat-head' }, [
        options.icon ? icon(options.icon, '13px') : null,
        h('span', options.label),
      ]),
      h('div', { class: 'fmd-stat-value' }, [
        String(options.value),
        options.unit ? h('small', options.unit) : null,
      ]),
      h('div', { class: 'fmd-stat-sub' }, options.sub ?? ''),
    ]);
  }

  function card(options: {
    title?: string;
    iconName?: IconName;
    hint?: any;
    children: any[];
    class?: string;
  }): any {
    return h('section', { class: ['fmd-card', options.class ?? ''] }, [
      options.title
        ? h('h2', { class: 'fmd-card-title' }, [
            options.iconName ? icon(options.iconName, '15px') : null,
            h('span', options.title),
            options.hint ? h('span', { class: 'fmd-card-hint' }, options.hint) : null,
          ])
        : null,
      ...options.children,
    ]);
  }

  function kvList(items: Array<{ label: string; value: any; mono?: boolean }>): any {
    return h(
      'div',
      { class: 'fmd-kv' },
      items.map((item) =>
        h('div', { class: 'fmd-kv-item' }, [
          h('div', { class: 'fmd-kv-label' }, item.label),
          h(
            'div',
            { class: ['fmd-kv-value', item.mono ? 'fmd-mono' : ''] },
            item.value === '' || item.value === null || item.value === undefined ? '--' : item.value,
          ),
        ]),
      ),
    );
  }

  function tag(text: string, type: TagType = 'info', iconName?: IconName): any {
    return h(
      ElTag,
      { size: 'small', type, effect: 'plain', disableTransitions: true },
      {
        default: () => [iconName ? icon(iconName, '11px') : null, h('span', { style: { marginLeft: iconName ? '3px' : '0' } }, text)],
      },
    );
  }

  function stateTag(state: string): any {
    const meta = STATE_TAGS[state] ?? { type: 'info', label: state || '未知' };
    return tag(meta.label, meta.type);
  }

  function healthTag(health: string | null): any {
    if (!health) return null;
    const meta = HEALTH_TAGS[health] ?? { type: 'info', label: health };
    return tag(meta.label, meta.type);
  }

  /**
   * 可点击排序的表头：文字 + 三态箭头（未排序 / 升序 / 降序）。
   * 排序状态由调用方持有（见 createSorter），这里只负责渲染与点击。
   */
  function sortableHeader(options: {
    label: string;
    active: boolean;
    order: SortOrder;
    /** 首次点击的方向，仅用于生成未排序时的提示文案 */
    firstOrder?: SortOrder;
    onClick: () => void;
  }): any {
    const firstOrder = options.firstOrder ?? 'desc';
    const firstLabel = firstOrder === 'desc' ? '降序' : '升序';
    const iconName = options.active ? (options.order === 'asc' ? 'caretUp' : 'caretDown') : 'sort';
    const hint = options.active
      ? options.order === 'asc'
        ? '当前升序，点击切换为降序'
        : '当前降序，点击取消排序'
      : `点击按${options.label}${firstLabel}排序`;

    return h(
      'span',
      { class: ['fmd-sort-th', options.active ? 'is-active' : ''], title: hint, onClick: options.onClick },
      [h('span', null, options.label), h('span', { class: 'fmd-sort-icon' }, icon(iconName, '11px'))],
    );
  }

  function chips(items: string[], muted = false): any {
    if (items.length === 0) return h('span', { class: 'fmd-dim' }, '--');
    return h(
      'div',
      { class: 'fmd-chips' },
      items.map((text) => h('span', { class: ['fmd-chip', muted ? 'is-muted' : ''] }, text)),
    );
  }

  function meter(percent: number, text: string, color?: string): any {
    const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
    const barColor = color ?? (safe >= 85 ? '#f56c6c' : safe >= 65 ? '#e6a23c' : undefined);
    return h('div', { class: 'fmd-meter' }, [
      h(ElProgress, {
        percentage: safe,
        showText: false,
        strokeWidth: 5,
        color: barColor,
      }),
      h('span', text),
    ]);
  }

  function table(options: TableOptions): any {
    return h(
      ElTable,
      {
        data: options.data,
        rowKey: options.rowKey ?? 'id',
        size: 'small',
        class: 'fmd-table',
        height: options.height,
        maxHeight: options.maxHeight,
        emptyText: options.emptyText ?? '暂无数据',
        rowClassName: options.onRowClick ? () => 'is-clickable' : undefined,
        onRowClick: options.onRowClick ? (row: any) => options.onRowClick?.(row) : undefined,
      },
      {
        default: () =>
          options.columns.map((column) =>
            h(
              ElTableColumn,
              {
                label: column.label,
                width: column.width,
                minWidth: column.minWidth,
                align: column.align ?? 'left',
                fixed: column.fixed,
                className: column.className,
                showOverflowTooltip: false,
              },
              {
                ...(column.header ? { header: () => column.header?.() } : {}),
                default: (scope: any) => column.render(scope.row),
              },
            ),
          ),
      },
    );
  }

  function stateBox(options: {
    iconName?: IconName;
    title: string;
    description?: string;
    action?: any;
  }): any {
    return h('div', { class: 'fmd-state' }, [
      h('div', { class: 'fmd-state-inner' }, [
        h('div', { class: 'fmd-state-icon' }, icon(options.iconName ?? 'warning')),
        h('div', { class: 'fmd-state-title' }, options.title),
        options.description ? h('div', { class: 'fmd-state-desc' }, options.description) : null,
        options.action ?? null,
      ]),
    ]);
  }

  function skeleton(rows = 6): any {
    return h('div', { class: 'fmd-card' }, [h(ElSkeleton, { animated: true, rows })]);
  }

  /**
   * 表格骨架屏：只在「首次打开页签」出现，用列宽比例模拟真实表格的轮廓。
   * 刷新（手动 / 自动）一律不展示，避免周期性闪烁。
   */
  function tableSkeleton(options: { rows?: number; columns?: number; label?: string } = {}): any {
    const rowCount = options.rows ?? 9;
    const columnCount = Math.max(3, options.columns ?? 5);
    const widths = ['34%', '18%', '12%', '14%', '12%', '10%', '10%', '8%'];

    const row = (index: number, head = false) =>
      h(
        'div',
        { class: ['fmd-skeleton-row', head ? 'is-head' : ''] },
        Array.from({ length: columnCount }, (_, column) =>
          h('span', {
            class: 'fmd-skeleton-bar',
            style: {
              width: widths[column % widths.length],
              animationDelay: `${((index * columnCount + column) % 12) * 60}ms`,
            },
          }),
        ),
      );

    return h('div', { class: 'fmd-table-skeleton', 'aria-busy': 'true', role: 'status' }, [
      row(0, true),
      ...Array.from({ length: rowCount }, (_, index) => row(index + 1)),
      h('div', { class: 'fmd-skeleton-status' }, [
        icon('refresh', '12px'),
        h('span', null, options.label ?? '正在加载数据…'),
      ]),
    ]);
  }

  function refreshButton(onClick: () => void, loading?: any, text = '刷新'): any {
    return h(
      ElButton,
      { size: 'small', loading: loading ? loading.value : false, onClick },
      { default: () => [icon('refresh', '13px'), h('span', { style: { marginLeft: '5px' } }, text)] },
    );
  }

  function copyButton(text: string | null | undefined, label = '复制'): any {
    return h(
      ElButton,
      {
        size: 'small',
        text: true,
        type: 'primary',
        onClick: () => {
          if (!text) return;
          copyText(text)
            .then(() => ElMessage.success('已复制'))
            .catch(() => ElMessage.error('复制失败'));
        },
      },
      { default: () => label },
    );
  }

  async function copyText(text: string): Promise<void> {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
    } finally {
      textarea.remove();
    }
  }

  function tooltip(text: string, content: any): any {
    return h(ElTooltip, { content: text, placement: 'top', showAfter: 300 }, { default: () => content });
  }

  function sideBySide(...items: any[]): any {
    return h('div', { class: 'fmd-chips' }, items.filter(Boolean));
  }

  return {
    h,
    EP,
    bytes,
    relative,
    relativeShort,
    formatDateTime,
    tableHeight,
    useTableHeight,
    icon,
    statCard,
    card,
    kvList,
    tag,
    stateTag,
    healthTag,
    sortableHeader,
    chips,
    meter,
    table,
    tableSkeleton,
    stateBox,
    skeleton,
    refreshButton,
    copyButton,
    tooltip,
    sideBySide,
  };
}

export type Ui = ReturnType<typeof createUi>;
