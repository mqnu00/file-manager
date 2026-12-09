/** 页面内各视图共享的上下文与默认配置。 */
import type { DockerApi, PluginSettings } from './api';
import type { RefLike, VueApi } from './host-types';
import type { Ui } from './ui';

export const DEFAULT_SETTINGS: PluginSettings = {
  logsTail: 200,
  showStats: true,
  refreshInterval: 10,
};

export interface PageContext {
  /** ctx.Vue：ref / computed / watch / onMounted 等 */
  vue: VueApi;
  ui: Ui;
  api: DockerApi;
  /** 插件默认配置（来自 config.yml 的 plugins.docker 段） */
  settings: PluginSettings;
  /** 全局刷新信号：页头「刷新」与自动刷新都会自增 */
  tick: RefLike<number>;
  /** 当前页签（视图切换时收起自身抽屉） */
  activeTab: RefLike<string>;
  /** SPA 内跳转（由插件 ctx.router.push 提供） */
  navigate: (path: string) => void;
}
