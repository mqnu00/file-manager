/**
 * 页面集成测试（node:test + jsdom + 真实 Vue/Element Plus）。
 *
 * 验证的是「插件产物」而不是源码：直接 import dist/frontend.js，
 * 用与宿主一致的 ctx 形状调用 install(ctx)，再把注册出来的页面组件挂到 jsdom 上，
 * 断言渲染结果与交互（切页签、打开详情抽屉）都不报错。
 *
 * 运行：npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const root = path.resolve(import.meta.dirname, '..');

/* ------------------------------ DOM 环境 ------------------------------ */

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>', {
  url: 'http://127.0.0.1:10502/plugin/docker',
  pretendToBeVisual: true,
});

const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
// Vue runtime-dom 需要一批 DOM 构造器做 instanceof 判定，逐个补到 globalThis
for (const name of [
  'HTMLElement',
  'SVGElement',
  'Element',
  'Node',
  'Text',
  'Comment',
  'Document',
  'DocumentFragment',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
  'CustomEvent',
  'DOMParser',
  'MutationObserver',
  'EventTarget',
  'HTMLInputElement',
  'HTMLTextAreaElement',
  'HTMLSelectElement',
  'HTMLDivElement',
  'HTMLSpanElement',
  'HTMLAnchorElement',
  'HTMLButtonElement',
  'HTMLImageElement',
  'HTMLBodyElement',
  'HTMLCollection',
  'FocusEvent',
]) {
  if (window[name]) globalThis[name] = window[name];
}
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);

try {
  Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
} catch {
  /* Node 已内置 navigator 且不可覆盖时忽略：插件只在复制按钮里用到 clipboard */
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverStub;
globalThis.ResizeObserver = ResizeObserverStub;

window.matchMedia = () => ({
  matches: false,
  media: '',
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {
    return false;
  },
});

/* ------------------------------ 测试数据 ------------------------------ */

const OVERVIEW = {
  available: true,
  version: {
    version: '27.0.3',
    apiVersion: '1.46',
    minApiVersion: '1.24',
    goVersion: 'go1.21.12',
    gitCommit: 'abc123',
    os: 'linux',
    arch: 'amd64',
    kernelVersion: '6.8.0-149-generic',
    buildTime: '2024-06-27T00:00:00Z',
  },
  info: {
    name: 'test-host',
    serverVersion: '27.0.3',
    operatingSystem: 'Ubuntu 22.04.5 LTS',
    osVersion: '22.04',
    osType: 'linux',
    architecture: 'x86_64',
    kernelVersion: '6.8.0-149-generic',
    cpus: 4,
    memTotal: 7718014976,
    memTotalHuman: '7.2 GB',
    storageDriver: 'overlay2',
    loggingDriver: 'json-file',
    cgroupDriver: 'systemd',
    cgroupVersion: '2',
    dockerRootDir: '/var/lib/docker',
    defaultRuntime: 'runc',
    liveRestoreEnabled: true,
    experimentalBuild: false,
    securityOptions: ['name=apparmor', 'name=cgroupns'],
    volumePlugins: ['local'],
    networkPlugins: ['bridge', 'host', 'overlay', 'null'],
    logPlugins: ['json-file', 'local', 'journald'],
    swarm: { state: 'inactive', controlAvailable: false, nodeId: '', managers: 0 },
    warnings: [],
  },
  counts: { containers: 3, running: 2, paused: 0, stopped: 1, images: 5, networks: 4, volumes: 6 },
  disk: {
    items: [
      { label: '镜像', count: 79, active: 31, size: 24 * 1024 ** 3, sizeHuman: '24 GB', reclaimable: 14 * 1024 ** 3, reclaimableHuman: '14 GB' },
      { label: '容器', count: 35, active: 25, size: 2 * 1024 ** 3, sizeHuman: '2 GB', reclaimable: 26 * 1024 ** 2, reclaimableHuman: '26 MB' },
      { label: '数据卷', count: 10, active: 5, size: 223 * 1024 ** 2, sizeHuman: '223 MB', reclaimable: 18 * 1024 ** 2, reclaimableHuman: '18 MB' },
      { label: '构建缓存', count: 189, active: 0, size: 9 * 1024 ** 3, sizeHuman: '9 GB', reclaimable: 9 * 1024 ** 3, reclaimableHuman: '9 GB' },
    ],
    totalSize: 35 * 1024 ** 3,
    totalSizeHuman: '35 GB',
    totalReclaimable: 23 * 1024 ** 3,
    totalReclaimableHuman: '23 GB',
  },
  elapsedMs: 42,
};

const CONTAINER_STATS = {
  cpuPercent: 8.06,
  memUsage: 382 * 1024 ** 2,
  memLimit: 1.5 * 1024 ** 3,
  memPercent: 24.89,
  netRx: 71 * 1024 ** 2,
  netTx: 5 * 1024 ** 2,
  blockRead: 735 * 1024 ** 2,
  blockWrite: 369 * 1024 ** 2,
  pids: 104,
};

const CONTAINERS = {
  available: true,
  statsRequested: true,
  elapsedMs: 88,
  containers: [
    {
      id: 'c7ee386e46b7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      shortId: 'c7ee386e46b7',
      name: 'napcat',
      image: 'napcat-local:latest',
      imageId: 'sha256:baaec3ce',
      command: '/usr/local/bin/napcat',
      createdAt: '2026-11-24T07:29:30.000Z',
      state: 'running',
      status: '运行中 2 周',
      health: 'healthy',
      restartCount: 0,
      exitCode: 0,
      ports: [{ privatePort: 6099, publicPort: 6099, type: 'tcp', hostIp: '0.0.0.0' }],
      networks: [{ name: 'napcat_default', ipAddress: '172.18.0.2', gateway: '172.18.0.1', macAddress: '02:42:ac:12:00:02' }],
      mounts: [{ type: 'volume', name: 'napcat_data', source: '/var/lib/docker/volumes/napcat_data/_data', destination: '/app/data', mode: 'rw', rw: true }],
      labels: { 'com.docker.compose.project': 'napcat', 'com.docker.compose.service': 'napcat' },
      composeProject: 'napcat',
      composeService: 'napcat',
      stats: CONTAINER_STATS,
    },
    {
      id: 'd93393796699bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      shortId: 'd93393796699',
      name: 'quark-helper',
      image: 'quark-helper:latest',
      imageId: 'sha256:2117b0ec',
      command: 'uvicorn app:app --host 0.0.0.0',
      createdAt: '2026-12-08T08:04:57.000Z',
      state: 'running',
      status: '运行中 2 小时 (healthy)',
      health: 'healthy',
      restartCount: 0,
      exitCode: 0,
      ports: [{ privatePort: 8771, publicPort: 8771, type: 'tcp', hostIp: '0.0.0.0' }],
      networks: [{ name: 'bridge', ipAddress: '172.17.0.7', gateway: '172.17.0.1', macAddress: '02:42:ac:11:00:07' }],
      mounts: [],
      labels: {},
      composeProject: null,
      composeService: null,
      // 占用明显高于 napcat，用于验证排序方向
      stats: {
        cpuPercent: 42.5,
        memUsage: 1.2 * 1024 ** 3,
        memLimit: 4 * 1024 ** 3,
        memPercent: 30,
        netRx: 1024,
        netTx: 2048,
        blockRead: 0,
        blockWrite: 0,
        pids: 42,
      },
    },
    {
      id: 'a1b2c3d4e5f6cccccccccccccccccccccccccccccccccccccccccccccccccccc',
      shortId: 'a1b2c3d4e5f6',
      name: 'batch-job',
      image: 'busybox:latest',
      imageId: 'sha256:aaaaaaaa',
      command: 'sleep infinity',
      createdAt: '2026-12-07T08:00:00.000Z',
      state: 'exited',
      status: '已退出 (137) · 1 天前',
      health: null,
      restartCount: 2,
      exitCode: 137,
      ports: [],
      networks: [{ name: 'bridge', ipAddress: '', gateway: '172.17.0.1', macAddress: '' }],
      mounts: [],
      labels: {},
      composeProject: null,
      composeService: null,
      stats: null,
    },
  ],
};

const CONTAINER_DETAIL = {
  available: true,
  container: {
    ...CONTAINERS.containers[0],
    hostname: 'c7ee386e46b7',
    user: 'root',
    workingDir: '/app',
    entrypoint: ['/usr/local/bin/napcat'],
    cmd: [],
    env: ['PATH=/usr/local/bin', 'TZ=Asia/Shanghai'],
    restartPolicy: 'unless-stopped',
    networkMode: 'napcat_default',
    privileged: false,
    startedAt: '2026-11-24T07:29:31.000Z',
    finishedAt: '0001-01-01T00:00:00.000Z',
    pid: 1234,
    logPath: '/var/lib/docker/containers/c7ee/logs/app.log',
    limits: { cpus: null, memory: null, memorySwap: null, pidsLimit: null },
    healthLog: [
      { start: '2026-12-08T08:00:00.000Z', end: '2026-12-08T08:00:01.000Z', exitCode: 0, output: 'ok' },
    ],
  },
};

const IMAGES = {
  available: true,
  elapsedMs: 30,
  // 三个维度（大小 / 使用容器 / 创建时间）互不相同，便于断言排序结果
  images: [
    {
      id: 'sha256:2117b0ececc0b40e46035576ace4d8a2aac7ddf227bf241d9e4f806533f6c230',
      shortId: '2117b0ececc0',
      repository: 'quark-helper',
      tag: 'latest',
      name: 'quark-helper:latest',
      digest: 'sha256:2117b0ec',
      createdAt: '2026-12-08T08:04:56.000Z',
      createdSince: '10 minutes ago',
      size: 185 * 1024 * 1024,
      sizeHuman: '185 MB',
      containers: 1,
      dangling: false,
    },
    {
      // 同一个镜像的另一个 tag：ID 与上一行相同（真实 docker images 的常见形态）
      id: 'sha256:2117b0ececc0b40e46035576ace4d8a2aac7ddf227bf241d9e4f806533f6c230',
      shortId: '2117b0ececc0',
      repository: 'quark-helper',
      tag: 'stable',
      name: 'quark-helper:stable',
      digest: null,
      createdAt: '2026-12-08T08:04:56.000Z',
      createdSince: '10 minutes ago',
      size: 185 * 1024 * 1024,
      sizeHuman: '185 MB',
      containers: 1,
      dangling: false,
    },
    {
      id: 'sha256:7777777777777777777777777777777777777777777777777777777777777777',
      shortId: '777777777777',
      repository: 'redis',
      tag: '7',
      name: 'redis:7',
      digest: null,
      createdAt: '2026-11-20T03:00:00.000Z',
      createdSince: '2 weeks ago',
      size: 900 * 1024 * 1024,
      sizeHuman: '900 MB',
      containers: 3,
      dangling: false,
    },
    {
      id: 'sha256:05db19785cfb564d25abe7d210cbcb0b8b178b35b03c42c9dc5ad3c24f313961',
      shortId: '05db19785cfb',
      repository: '<none>',
      tag: '<none>',
      name: '<none>:<none>',
      digest: null,
      createdAt: '2026-12-07T07:55:14.000Z',
      createdSince: '1 day ago',
      size: 500 * 1024 * 1024,
      sizeHuman: '500 MB',
      containers: 0,
      dangling: true,
    },
  ],
};

const NETWORKS = {
  available: true,
  elapsedMs: 18,
  networks: [
    {
      id: '4556c01fa471cccccccccccccccccccccccccccccccccccccccccccccccc',
      shortId: '4556c01fa471',
      name: 'bridge',
      driver: 'bridge',
      scope: 'local',
      created: '2026-11-24T00:10:18.000Z',
      internal: false,
      ipv6: false,
      attachable: false,
      ingress: false,
      subnets: [{ subnet: '172.17.0.0/16', gateway: '172.17.0.1' }],
      containers: [
        { id: 'd93393796699', shortId: 'd93393796699', name: 'quark-helper', ipv4: '172.17.0.2', ipv6: '', mac: '02:42:ac:11:00:02' },
      ],
      labels: {},
      options: {},
      composeProject: null,
    },
  ],
};

const VOLUMES = {
  available: true,
  elapsedMs: 21,
  volumes: [
    {
      name: 'napcat_data',
      driver: 'local',
      scope: 'local',
      mountpoint: '/var/lib/docker/volumes/napcat_data/_data',
      size: 4096,
      sizeHuman: '4 KB',
      links: 1,
      labels: {},
      containers: [{ name: 'napcat', destination: '/app/data', mode: 'rw' }],
      anonymous: false,
    },
  ],
};

/* ------------------------------ 宿主 ctx 模拟 ------------------------------ */

function createCtx(Vue, ElementPlus) {
  const routes = [];
  const navItems = [];
  window.__fm_nav_actions = {
    register: (item) => {
      navItems.push(item);
    },
    unregister: () => {},
    list: () => navItems,
    subscribe: () => () => {},
  };

  function resolveUrl(url, queryParams) {
    const [rawPath, query = ''] = url.split('?');
    // 宿主 axios 实例的 baseURL 为 /api；这里两种形态都兼容
    const pathOnly = rawPath.replace(/^\/api/, '').replace(/^\/plugin\/docker/, '');
    const params = new URLSearchParams(query);
    // 第二参数 config.params 是 axios 的实际传参方式（如 ?stats=1）
    for (const [key, value] of Object.entries(queryParams ?? {})) params.set(key, String(value));

    if (pathOnly === '/settings') {
      return { available: true, settings: { logsTail: 200, showStats: true, refreshInterval: 10 } };
    }
    if (pathOnly === '/health') return { available: true, version: OVERVIEW.version, elapsedMs: 5 };
    if (pathOnly === '/overview') return OVERVIEW;
    if (pathOnly === '/containers') {
      return params.get('stats') === '1'
        ? CONTAINERS
        : { ...CONTAINERS, containers: CONTAINERS.containers.map((c) => ({ ...c, stats: null })) };
    }
    if (/^\/containers\/[^/]+\/logs$/.test(pathOnly)) {
      return { available: true, id: 'c7ee386e46b7', tail: 200, logs: 'log line 1\nlog line 2', truncated: false };
    }
    if (/^\/containers\/[^/]+$/.test(pathOnly)) return CONTAINER_DETAIL;
    if (pathOnly === '/images') return IMAGES;
    if (/^\/images\/[^/]+$/.test(pathOnly)) {
      return {
        available: true,
        image: {
          ...IMAGES.images[0],
          repoTags: ['quark-helper:latest'],
          repoDigests: [],
          architecture: 'amd64',
          os: 'linux',
          author: '',
          entrypoint: ['/entrypoint.sh'],
          cmd: [],
          env: ['PATH=/usr/local/bin'],
          exposedPorts: ['8771/tcp'],
          workingDir: '/app',
          user: 'root',
          labels: { 'com.example': '1' },
          layers: 7,
          usedBy: [{ id: 'c7ee386e46b7', shortId: 'c7ee386e46b7', name: 'napcat', state: 'running' }],
        },
      };
    }
    if (pathOnly === '/networks') return NETWORKS;
    if (pathOnly === '/volumes') return VOLUMES;
    throw new Error(`unexpected url: ${url}`);
  }

  /**
   * 故意拖慢的接口：用来观察「首次打开页签」时的骨架屏。
   * 默认只拖慢 /networks，且仅在它第一次被请求时生效。
   */
  const slowPaths = new Set(['/networks']);
  const slowHits = new Set();

  return {
    Vue,
    ElementPlus,
    pluginData: {
      get: async () => true,
      set: async () => {},
      remove: async () => {},
      all: async () => ({}),
    },
    stores: {},
    api: {
      instance: {
        get: async (url, config) => {
          const pathOnly = url.split('?')[0];
          const slowKey = [...slowPaths].find((suffix) => pathOnly.endsWith(suffix));
          if (slowKey && !slowHits.has(slowKey)) {
            slowHits.add(slowKey);
            await new Promise((resolve) => setTimeout(resolve, 400));
          }
          return { data: resolveUrl(url, config?.params) };
        },
      },
    },
    composables: {},
    platform: { fileOpen: null, PLUGINS_CHANGED_EVENT: 'fm:plugins-changed' },
    utils: {
      formatSize: (n) => `${n} B`,
      formatTime: (t) => t,
      formatSpeed: (n) => `${n}`,
      formatProgress: () => '',
    },
    constants: {
      STORAGE_KEY_SESSION: 'fm_session',
      STORAGE_KEY_THEME: 'fm_theme',
      THEME_CLASS_CYBER: 'cyber',
      THEME_VALUE_CYBER: 'cyber',
      THEME_VALUE_LIGHT: 'light',
      API_BASE_URL: '/api',
    },
    router: {
      addRoute: (route) => {
        routes.push(route);
        return () => {};
      },
      push: async () => {},
      replace: async () => {},
      currentRoute: { value: { path: '/plugin/docker', query: {} } },
    },
    __routes: routes,
    __navItems: navItems,
  };
}

/* ------------------------------ 测试主体 ------------------------------ */

const flush = () => new Promise((resolve) => setTimeout(resolve, 30));

async function waitForValue(getter, timeout = 3000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    const value = getter();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return null;
}

async function waitFor(predicate, timeout = 3000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  return false;
}

test('Docker 插件：安装、渲染与交互', async (t) => {
  const Vue = await import('vue');
  const ElementPlus = await import('element-plus');
  const bundle = await import(pathToFileURL(path.join(root, 'dist/frontend.js')).href);

  const ctx = createCtx(Vue, ElementPlus);

  assert.equal(typeof bundle.install, 'function', '前端产物必须导出 install');

  const teardown = await bundle.install(ctx);
  assert.equal(ctx.__routes.length, 1, 'install 应注册一个页面路由');
  assert.equal(ctx.__routes[0].path, '/plugin/docker');
  assert.equal(ctx.__routes[0].meta.requiresAuth, true, '页面必须要求登录');
  assert.equal(ctx.__navItems.length, 1, 'install 应注册顶栏导航项');
  assert.equal(ctx.__navItems[0].path, '/plugin/docker');
  assert.equal(ctx.__navItems[0].label, 'Docker');
  assert.equal(typeof teardown, 'function', 'install 应返回 teardown');
  assert.ok(document.getElementById('fmd-style'), '样式应已注入');

  const pageComponent = ctx.__routes[0].component;
  const errors = [];
  const app = Vue.createApp(pageComponent);
  app.config.errorHandler = (error) => errors.push(error);
  app.config.warnHandler = (message) => errors.push(new Error(message));
  app.mount(document.getElementById('app'));

  const body = () => document.body.textContent ?? '';

  await t.test('概览页渲染守护进程与统计信息', async () => {
    const ready = await waitFor(() => body().includes('容器总数') && body().includes('容器状态分布'));
    assert.ok(ready, `概览未渲染完成，当前文本：${body().slice(0, 400)}`);
    assert.ok(body().includes('Docker 27.0.3'), '页头应显示守护进程版本');
    assert.ok(body().includes('overlay2'), '应展示存储驱动');
    assert.ok(body().includes('存储占用'), '应展示存储占用卡片');
    assert.ok(body().includes('35 GB'), '应展示合计存储');
    assert.deepEqual(errors, [], `渲染过程不应报错：${errors.map((e) => e?.message).join(' | ')}`);
  });

  await t.test('切到容器页签并渲染容器列表', async () => {
    const tabs = Array.from(document.querySelectorAll('.el-tabs__item'));
    const target = tabs.find((tab) => (tab.textContent ?? '').includes('容器'));
    assert.ok(target, '应存在容器页签');
    target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

    const ready = await waitFor(() => body().includes('napcat') && body().includes('quark-helper'));
    assert.ok(ready, `容器列表未渲染：${body().slice(0, 400)}`);
    assert.ok(body().includes('运行中'), '应展示容器状态标签');
    assert.ok(body().includes('6099→6099'), '应展示端口映射');
    assert.ok(body().includes('实时占用'), '应有实时占用开关');
    assert.deepEqual(errors, [], `切页签过程不应报错：${errors.map((e) => e?.message).join(' | ')}`);
  });

  await t.test('CPU / 内存列表头可点击排序', async () => {
    const rowNames = () =>
      [...document.querySelectorAll('#pane-containers .fmd-table .el-table__body tr')].map(
        (tr) => tr.querySelector('.fmd-primary span')?.textContent?.trim() ?? '',
      );
    const sortableHeader = (label) =>
      [...document.querySelectorAll('.el-table__header th')]
        .filter((th) => (th.textContent ?? '').includes(label))
        .map((th) => th.querySelector('.fmd-sort-th'))
        .filter(Boolean)
        .at(-1);

    assert.deepEqual(rowNames(), ['napcat', 'quark-helper', 'batch-job'], '默认保持 docker ps 顺序');

    const cpuHeader = sortableHeader('CPU');
    assert.ok(cpuHeader, 'CPU 表头应是可点击排序表头');
    assert.ok(cpuHeader.classList.contains('is-active') === false);

    // 第一次点击：降序（占用最高在前）
    cpuHeader.click();
    await flush();
    assert.deepEqual(rowNames(), ['quark-helper', 'napcat', 'batch-job'], '降序应把占用最高的排最前');
    assert.ok(body().includes('按CPU降序'), '工具栏应显示当前排序');

    // 第二次点击：升序
    sortableHeader('CPU').click();
    await flush();
    assert.deepEqual(rowNames(), ['napcat', 'quark-helper', 'batch-job'], '升序应把占用最低的排最前');
    assert.ok(body().includes('按CPU升序'));

    // 第三次点击：取消排序，恢复默认顺序
    sortableHeader('CPU').click();
    await flush();
    assert.deepEqual(rowNames(), ['napcat', 'quark-helper', 'batch-job']);
    assert.ok(!body().includes('按CPU升序'), '取消后不再显示排序提示');

    // 内存列同样可排序，且切换指标后按内存大小排
    sortableHeader('内存').click();
    await flush();
    assert.deepEqual(rowNames(), ['quark-helper', 'napcat', 'batch-job'], '内存降序按实际占用字节数排');
    assert.ok(body().includes('按内存降序'));

    // 「清除排序」按钮恢复默认
    const clearButton = [...document.querySelectorAll('.fmd-toolbar button')].find((btn) =>
      (btn.textContent ?? '').includes('清除排序'),
    );
    assert.ok(clearButton, '排序生效时应出现清除按钮');
    clearButton.click();
    await flush();
    assert.deepEqual(rowNames(), ['napcat', 'quark-helper', 'batch-job']);
    assert.deepEqual(errors, [], `排序过程不应报错：${errors.map((e) => e?.message).join(' | ')}`);
  });

  await t.test('点击容器行打开详情抽屉', async () => {
    const row = document.querySelector('.fmd-table .el-table__body tr');
    assert.ok(row, '应渲染出表格行');
    row.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

    const ready = await waitFor(() => body().includes('基础信息') && body().includes('实时资源（单次采样）'));
    assert.ok(ready, `详情抽屉未渲染：${body().slice(0, 600)}`);
    assert.ok(body().includes('/entrypoint.sh') || body().includes('napcat'), '抽屉应展示容器详情');
    assert.deepEqual(errors, [], `打开抽屉不应报错：${errors.map((e) => e?.message).join(' | ')}`);
  });

  await t.test('首次打开页签先显示加载骨架，数据到达后替换为表格', async () => {
    // 网络页签此时还没打开过，其接口被拖慢 240ms
    const tab = [...document.querySelectorAll('.el-tabs__item')].find((item) =>
      (item.textContent ?? '').includes('网络'),
    );
    tab.click();

    // 一次求值同时取「骨架是否存在 / 行数 / 文案」，避免轮询与断言之间的竞态
    const snapshot = await waitForValue(() => {
      const pane = document.querySelector('.fmd-tabs #pane-networks');
      const skeleton = pane?.querySelector('.fmd-table-skeleton');
      if (!skeleton) return null;
      return {
        rows: pane.querySelectorAll('.el-table__body tr').length,
        text: skeleton.textContent ?? '',
        bars: skeleton.querySelectorAll('.fmd-skeleton-bar').length,
      };
    }, 3000);

    assert.ok(snapshot, '首次打开页签应先出现骨架屏');
    assert.ok(snapshot.text.includes('正在加载网络列表'), '骨架屏应带加载提示文案');
    assert.ok(snapshot.bars >= 20, '骨架屏应有占位条纹（模拟表格轮廓）');
    assert.equal(snapshot.rows, 0, '骨架屏期间不应渲染表格行');

    const loaded = await waitFor(
      () => document.querySelectorAll('#pane-networks .el-table__body tr').length > 0,
      4000,
    );
    assert.ok(loaded, '数据到达后应渲染表格');
    assert.equal(
      document.querySelector('#pane-networks .fmd-table-skeleton'),
      null,
      '加载完成后骨架屏必须移除',
    );
    // 页面级页签与容器抽屉内的页签不能产生重复的面板 id
    const paneIds = [...document.querySelectorAll('.el-tab-pane')].map((pane) => pane.id);
    assert.equal(new Set(paneIds).size, paneIds.length, `面板 id 不应重复：${paneIds.join(',')}`);
  });

  await t.test('刷新（自动刷新走同一路径）不出现加载骨架', async () => {
    const refreshButton = [...document.querySelectorAll('.fmd-header button')].find((button) =>
      (button.textContent ?? '').includes('刷新'),
    );
    assert.ok(refreshButton, '页头应有刷新按钮');
    refreshButton.click();

    await flush();
    assert.equal(document.querySelectorAll('.fmd-table-skeleton').length, 0, '刷新过程中不应出现骨架屏');
    // 已加载的内容保持可见，不会被清空
    assert.ok(document.querySelectorAll('#pane-containers .el-table__body tr').length > 0, '刷新时表格内容应保留');

    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(document.querySelectorAll('.fmd-table-skeleton').length, 0, '刷新结束后也不应出现骨架屏');
  });

  await t.test('切到镜像 / 网络 / 数据卷页签', async () => {
    for (const [label, expect] of [
      ['镜像', 'quark-helper'],
      ['网络', '172.17.0.0/16'],
      ['数据卷', 'napcat_data'],
    ]) {
      const tabs = Array.from(document.querySelectorAll('.el-tabs__item'));
      const target = tabs.find((tab) => (tab.textContent ?? '').includes(label));
      assert.ok(target, `应存在${label}页签`);
      target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      const ready = await waitFor(() => body().includes(expect));
      assert.ok(ready, `${label}页签未渲染出 ${expect}：${body().slice(0, 400)}`);
    }
    assert.deepEqual(errors, [], `切换页签不应报错：${errors.map((e) => e?.message).join(' | ')}`);
  });

  await t.test('镜像表头可点击排序（大小 / 使用容器 / 创建于）', async () => {
    const tab = [...document.querySelectorAll('.el-tabs__item')].find((item) =>
      (item.textContent ?? '').includes('镜像'),
    );
    tab.click();
    const ready = await waitFor(() => document.querySelectorAll('#pane-images .fmd-table .el-table__body tr').length === 4);
    assert.ok(ready, '镜像列表应渲染四行');

    /** 行标识用「仓库:标签」——同一 ID 的多 tag 是两行，行数不能因为 key 冲突而丢失 */
    const rowKeys = () =>
      [...document.querySelectorAll('#pane-images .fmd-table .el-table__body tr')].map((tr) => {
        const cell = tr.querySelectorAll('td')[0];
        const repo = cell?.querySelector('.fmd-primary span')?.textContent?.trim() ?? '';
        const tag = cell?.querySelector('.fmd-badge')?.textContent?.trim() ?? '';
        return `${repo}:${tag}`;
      });
    const sortableHeader = (label) =>
      [...document.querySelectorAll('#pane-images .el-table__header th')]
        .filter((th) => (th.textContent ?? '').replace(/\s+/g, '') === label)
        .map((th) => th.querySelector('.fmd-sort-th'))
        .filter(Boolean)
        .at(-1);

    // 排序控件应来自表头，而不是下拉框
    assert.equal(document.querySelectorAll('#pane-images .el-select').length, 0, '镜像工具栏不应再有排序下拉框');
    for (const label of ['大小', '使用容器', '创建于']) {
      assert.ok(sortableHeader(label), `${label} 表头应可点击排序`);
    }

    // 默认顺序（后端）：命名镜像按仓库名，悬空镜像最后；同 ID 多 tag 的两行都要在
    assert.deepEqual(rowKeys(), ['quark-helper:latest', 'quark-helper:stable', 'redis:7', '<none>:<none>']);
    assert.equal(new Set(rowKeys()).size, 4, '同一镜像的多个 tag 不能被合并/重复渲染');

    // 大小降序：900MB → 500MB → 185MB(两个 tag，保持原相对顺序)
    sortableHeader('大小').click();
    await flush();
    assert.deepEqual(rowKeys(), ['redis:7', '<none>:<none>', 'quark-helper:latest', 'quark-helper:stable']);
    assert.ok(body().includes('按大小降序'));

    // 大小升序
    sortableHeader('大小').click();
    await flush();
    assert.deepEqual(rowKeys(), ['quark-helper:latest', 'quark-helper:stable', '<none>:<none>', 'redis:7']);
    assert.ok(body().includes('按大小升序'));

    // 使用容器降序：3 → 1 → 1 → 0
    sortableHeader('使用容器').click();
    await flush();
    assert.deepEqual(rowKeys(), ['redis:7', 'quark-helper:latest', 'quark-helper:stable', '<none>:<none>']);
    assert.ok(body().includes('按使用容器降序'));

    // 创建于降序：12-08 → 12-07 → 11-20
    sortableHeader('创建于').click();
    await flush();
    assert.deepEqual(rowKeys(), ['quark-helper:latest', 'quark-helper:stable', '<none>:<none>', 'redis:7']);
    assert.ok(body().includes('按创建于降序'));

    // 再点一次：升序（最早的在前）
    sortableHeader('创建于').click();
    await flush();
    assert.deepEqual(rowKeys(), ['redis:7', '<none>:<none>', 'quark-helper:latest', 'quark-helper:stable']);

    // 第三次点击同一列：取消排序，回到默认顺序
    sortableHeader('创建于').click();
    await flush();
    assert.deepEqual(rowKeys(), ['quark-helper:latest', 'quark-helper:stable', 'redis:7', '<none>:<none>'], '取消排序后应回到默认顺序');
    assert.ok(!body().includes('按创建于'), '取消后不再显示排序提示');

    assert.deepEqual(errors, [], `镜像排序不应报错：${errors.map((e) => e?.message).join(' | ')}`);
  });

  await t.test('teardown 清理样式与导航', async () => {
    await teardown();
    assert.equal(document.getElementById('fmd-style'), null, 'teardown 应移除注入的样式');
  });

  app.unmount();
  await flush();
});
