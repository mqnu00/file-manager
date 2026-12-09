/**
 * 表头点击排序的通用状态机（容器 CPU/内存、镜像 大小/使用容器/创建于 共用）。
 *
 * 与 Element Plus 内置 `sortable` 的区别：
 * - 空值（未采集的 stats、无日期的条目）在升序/降序下都固定排在最后；
 * - 三态循环与表头箭头一致：首方向 → 反方向 → 取消；
 * - 排序在计算属性里做，不改变原始列表顺序，取消后立即回到默认顺序（即 docker CLI 顺序）。
 */
import type { RefLike as Ref, VueApi } from './host-types';

export type SortOrder = 'asc' | 'desc';

export interface SorterOptions<K extends string> {
  /** 首次点击的方向，默认 desc（占用最多 / 最大 / 最新在前） */
  firstOrder?: SortOrder;
  /** 每次点击排序前触发（如：没有实时数据时先开启采集） */
  onBeforeSort?: (key: K) => void;
}

export interface Sorter<K extends string> {
  /** 当前排序键；none 表示按后端返回的默认顺序 */
  key: Ref<K | 'none'>;
  order: Ref<SortOrder>;
  isActive(key: K): boolean;
  /** 点击表头：首方向 → 反方向 → 取消 */
  toggle(key: K): void;
  clear(): void;
  /** 按当前状态排序；metric 返回 null 的条目恒定置后 */
  apply<T>(list: T[], metric: (item: T) => number | null): T[];
}

export function createSorter<K extends string>(
  vue: VueApi,
  options: SorterOptions<K> = {},
): Sorter<K> {
  const firstOrder: SortOrder = options.firstOrder ?? 'desc';
  // vue.ref 的泛型重载在「联合类型含类型参数」时会走 Ref 分支，这里显式断言回 Ref
  const key = vue.ref('none') as Ref<'none' | K>;
  const order = vue.ref(firstOrder) as Ref<SortOrder>;

  function isActive(target: K): boolean {
    return key.value === target;
  }

  function toggle(target: K): void {
    options.onBeforeSort?.(target);
    if (key.value !== target) {
      key.value = target;
      order.value = firstOrder;
      return;
    }
    if (order.value === firstOrder) {
      order.value = firstOrder === 'desc' ? 'asc' : 'desc';
      return;
    }
    key.value = 'none';
    order.value = firstOrder;
  }

  function clear(): void {
    key.value = 'none';
    order.value = firstOrder;
  }

  function apply<T>(list: T[], metric: (item: T) => number | null): T[] {
    if (key.value === 'none') return list;
    const direction = order.value === 'asc' ? 1 : -1;
    return [...list].sort((left, right) => {
      const a = metric(left);
      const b = metric(right);
      if (a === null && b === null) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      return (a - b) * direction;
    });
  }

  return { key, order, isActive, toggle, clear, apply };
}
