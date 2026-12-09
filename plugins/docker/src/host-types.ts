/**
 * 宿主能力的类型门面。
 *
 * 插件源码一律从宿主 d.ts 取 Vue / Element Plus 的类型，不再自己 `import type ... from 'vue'`：
 * 本仓库的 backend（`file:../../backend`）自带一份 vue 用于前端构建，插件若再装一份，
 * 两份 vue 的类型身份不同会让 `ctx.Vue` 与本插件类型互不兼容（TS 报 api.ts / h() 不匹配）。
 */
import type { FrontendPluginContext } from '@mqn00/file-manager/plugin/frontend';

/** 宿主注入的 Vue 命名空间（ref / computed / h / defineComponent …） */
export type VueApi = FrontendPluginContext['Vue'];

/** 宿主注入的 Element Plus 命名空间 */
export type ElementPlusApi = FrontendPluginContext['ElementPlus'];

/** 结构化的 ref 类型：真实 Ref 可直接赋值，避免依赖 vue 的类型身份 */
export interface RefLike<T> {
  value: T;
}
