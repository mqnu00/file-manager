/**
 * 目录列表滚动位置记忆（模块级 Map，仅当前页面会话有效）。
 *
 * - 离开一个目录时保存列表滚动位置；
 * - 返回上级目录、或从查看页/设置页回到主页时恢复该目录的滚动位置；
 * - 进入子目录时由调用方负责滚动回顶部。
 */
const positions = new Map<string, number>()

/** 保存目录列表的滚动位置（负数按 0 处理） */
export function saveScrollPosition(path: string, top: number): void {
  positions.set(path, Math.max(0, Number.isFinite(top) ? top : 0))
}

/** 读取目录列表上次保存的滚动位置；没有记录返回 undefined */
export function getScrollPosition(path: string): number | undefined {
  return positions.get(path)
}

/** 清空全部记忆（测试隔离用；正常流程不调用） */
export function clearScrollPositions(): void {
  positions.clear()
}
