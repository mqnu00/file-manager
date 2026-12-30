/**
 * 文件打开分发的共用逻辑（FileTable 与 FileGrid 共用）。
 * 依赖平台注册表 `@/platform/fileOpen`，渲染期调用会追踪 handlers ref，
 * 插件注册/注销处理器后视图自动重算 is-openable 标记。
 */
import { getFileOpenApi } from '@/platform/fileOpen'
import type { FileItem } from '@/types'

/** 是否有插件声明可打开该文件（渲染期打 is-openable 标记） */
export function isFileOpenable(file: FileItem): boolean {
  if (file.isDirectory || file.broken) return false
  const handler = getFileOpenApi().resolve(file)
  if (!handler) return false
  return handler.isOpenable ? handler.isOpenable(file) : handler.canOpen(file)
}

/** 把文件分发给首个 canOpen 命中的打开 handler；没有 handler 返回 false */
export function openFileWithHandler(file: FileItem): boolean {
  if (file.isDirectory || file.broken) return false
  const handler = getFileOpenApi().resolve(file)
  if (!handler) return false
  void handler.open(file)
  return true
}
