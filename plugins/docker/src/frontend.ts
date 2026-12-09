/**
 * 前端插件入口。
 *
 * 宿主以 `import('/plugins-assets/docker/dist/frontend.js')` 动态加载本模块并调用
 * `install(ctx)`；返回值作为 teardown，由平台在卸载/重载时调用。
 *
 * 约束：本文件及其依赖不得 import 任何第三方运行时包（浏览器侧没有模块解析），
 * Vue / Element Plus 一律从 ctx 取；产物是单个自包含 ESM 文件（见 build.mjs）。
 */
import type { FrontendPluginContext } from '@mqn00/file-manager/plugin/frontend';
import { injectStyles, removeStyles } from './style';
import { createIconFactory } from './icons';
import { createUi } from './ui';
import { createDockerApi } from './api';
import { createDockerPage } from './page';
import { DEFAULT_SETTINGS } from './context';

const NAV_ID = 'docker';
const ROUTE_PATH = '/plugin/docker';

/** 拉取插件配置（失败或超时都退回默认值，绝不阻塞页面注册） */
async function loadSettings(api: ReturnType<typeof createDockerApi>): Promise<typeof DEFAULT_SETTINGS> {
  try {
    const payload = await Promise.race([
      api.settings(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('timeout')), 3000);
      }),
    ]);
    return { ...DEFAULT_SETTINGS, ...payload.settings };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export const install = async (ctx: FrontendPluginContext) => {
  injectStyles();

  const icon = createIconFactory(ctx.Vue);
  const ui = createUi(ctx, icon);
  const api = createDockerApi(ctx);
  const settings = await loadSettings(api);

  const page = createDockerPage({
    vue: ctx.Vue,
    ui,
    api,
    settings,
    pluginData: (ctx as any).pluginData,
    navigate: (path: string) => {
      void ctx.router.push(path);
    },
  });

  ctx.router.addRoute({
    path: ROUTE_PATH,
    component: page,
    meta: { requiresAuth: true },
  });

  const navApi = (window as any).__fm_nav_actions;
  if (navApi && typeof navApi.register === 'function') {
    navApi.register({
      id: NAV_ID,
      label: 'Docker',
      path: ROUTE_PATH,
      icon: icon('docker'),
    });
  } else {
    console.warn('[docker] 主应用未暴露顶栏导航注册表（__fm_nav_actions），入口图标不可用');
  }

  console.log('[docker] Docker 管理插件已加载（只读模式）');

  return () => {
    const api2 = (window as any).__fm_nav_actions;
    if (api2 && typeof api2.unregister === 'function') {
      api2.unregister(NAV_ID);
    }
    removeStyles();
  };
};
