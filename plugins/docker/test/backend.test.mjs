/**
 * 后端接口测试（node:test + express + 假 docker CLI）。
 *
 * 直接加载 dist/backend.js，用与宿主一致的 ctx 形状调用 install(ctx)，
 * 再把插件路由挂到真实 express 上发请求；docker 命令由 test/fixtures/fake-docker.mjs 冒充，
 * 因此无需真实 daemon，也能覆盖「daemon 不可用」的降级路径。
 *
 * 运行：npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import express from 'express';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const fakeDocker = path.join(root, 'test', 'fixtures', 'fake-docker.mjs');

// docker.ts 在模块加载时读取该环境变量，必须先设置再 require
process.env.FILE_MANAGER_DOCKER_BIN = fakeDocker;

const backend = require(path.join(root, 'dist', 'backend.js'));

const logs = [];

function createCtx() {
  const router = express.Router();
  const pluginRouter = express.Router();

  const ctx = {
    app: pluginRouter,
    express: { Router: express.Router },
    middleware: {
      auth: (req, res, next) => {
        if (req.headers.authorization !== 'Bearer test-token') {
          res.status(401).json({ error: '未提供认证令牌' });
          return;
        }
        next();
      },
      errorHandler: (err, req, res, next) => next(err),
      asyncHandler: (fn) => fn,
      session: {},
    },
    config: {
      get: () => ({
        plugins: {
          docker: { logsTail: 120, showStats: true, refreshInterval: 15 },
        },
      }),
      reload: () => ({}),
      update: () => ({}),
      updatePlugin: () => ({}),
      getSanitized: () => ({}),
      isDefaultToken: () => false,
    },
    services: {},
    utils: {
      logger: {
        log: (level, tag, message) => logs.push(`${level} ${tag} ${message}`),
      },
      AppError: class AppError extends Error {},
      path: { safe: (p) => p, getStorageRoot: () => '/', isVirtualFs: () => false, calculateDirSize: () => 0 },
      sse: {},
      packageManager: { detect: () => 'npm' },
    },
    dataDir: '/tmp/fm-docker-test',
    storage: { get: () => undefined, set: () => {}, delete: () => {}, has: () => false, keys: () => [], all: () => ({}) },
    registerService: () => {},
    getService: () => null,
    manageService: () => {},
    startService: () => {},
    stopService: () => {},
    waitForService: async () => {},
    isServiceRunning: () => false,
  };

  const app = express();
  app.use(express.json());
  backend.install(ctx);
  app.use(pluginRouter);
  return { app, router };
}

async function withServer(fn) {
  const { app } = createCtx();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const request = (url, init = {}) =>
    fetch(`http://127.0.0.1:${port}${url}`, {
      ...init,
      headers: { Authorization: 'Bearer test-token', ...(init.headers ?? {}) },
    });
  try {
    await fn(request);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Docker 插件后端：只读接口', async (t) => {
  await withServer(async (request) => {
    await t.test('GET /settings 返回插件配置', async () => {
      const response = await request('/api/plugin/docker/settings');
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.deepEqual(body.settings, { logsTail: 120, showStats: true, refreshInterval: 15 });
    });

    await t.test('GET /overview 汇总守护进程与磁盘占用', async () => {
      const response = await request('/api/plugin/docker/overview');
      const body = await response.json();
      assert.equal(body.available, true);
      assert.equal(body.counts.containers, 2);
      assert.equal(body.counts.running, 1);
      assert.equal(body.version.version, '27.0.3');
      assert.equal(body.info.storageDriver, 'overlay2');
      assert.equal(body.disk.items.length, 4);
      assert.equal(body.disk.items[0].label, '镜像');
      assert.ok(body.disk.totalSize > 0);
    });

    await t.test('GET /containers 返回容器、端口去重与实时统计', async () => {
      const response = await request('/api/plugin/docker/containers?stats=1');
      const body = await response.json();
      assert.equal(body.available, true);
      assert.equal(body.statsRequested, true);
      assert.equal(body.containers.length, 2);

      const web = body.containers.find((item) => item.name === 'web-app');
      assert.ok(web, '应包含 web-app 容器');
      assert.equal(web.state, 'running');
      assert.equal(web.health, 'healthy');
      assert.equal(web.composeProject, 'demo');
      // IPv4 与 IPv6 的重复绑定应合并成一条
      assert.equal(web.ports.filter((port) => port.privatePort === 8000).length, 1);
      assert.equal(web.ports.find((port) => port.privatePort === 8000).publicPort, 8080);
      // 仅暴露未发布的端口 publicPort 为 null
      assert.equal(web.ports.find((port) => port.privatePort === 9000).publicPort, null);
      assert.equal(web.mounts[0].name, 'demo_data');
      assert.ok(web.stats && web.stats.cpuPercent > 0);

      const exited = body.containers.find((item) => item.name === 'batch-job');
      assert.equal(exited.state, 'exited');
      assert.equal(exited.exitCode, 137);
      assert.equal(exited.stats, null);
    });

    await t.test('GET /containers/:id 返回详情（含健康检查与环境变量）', async () => {
      const response = await request(`/api/plugin/docker/containers/${'c7ee386e46b7a1c2d3e4f50617283940aabbccddeeff00112233445566778899'}`);
      const body = await response.json();
      assert.equal(body.available, true);
      assert.equal(body.container.name, 'web-app');
      assert.equal(body.container.workingDir, '/app');
      assert.equal(body.container.user, '1000:1000');
      assert.deepEqual(body.container.env, ['PATH=/usr/local/bin', 'TZ=Asia/Shanghai']);
      assert.equal(body.container.healthLog.length, 1);
      assert.equal(body.container.limits.cpus, null);
    });

    await t.test('GET /containers/:id/logs 返回日志尾部', async () => {
      const response = await request('/api/plugin/docker/containers/8080/logs?tail=50');
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.tail, 50);
      assert.match(body.logs, /listening on 8000/);
    });

    await t.test('GET /images 按容器反查使用数', async () => {
      const response = await request('/api/plugin/docker/images');
      const body = await response.json();
      assert.equal(body.images.length, 2);
      const used = body.images.find((image) => image.repository === 'demo/web');
      assert.equal(used.containers, 1, 'web-app 使用了 demo/web 镜像');
      const dangling = body.images.find((image) => image.dangling);
      assert.equal(dangling.containers, 0);
      // 默认顺序对齐 docker images：命名镜像在前（按仓库名），悬空镜像最后
      assert.equal(body.images[0].repository, 'demo/web');
      assert.equal(body.images.at(-1).dangling, true);
    });

    await t.test('GET /images/:id 返回配置与关联容器', async () => {
      const response = await request('/api/plugin/docker/images/sha256:2117b0ececc0b40e46035576ace4d8a2aac7ddf227bf241d9e4f806533f6c230');
      const body = await response.json();
      assert.equal(body.image.layers, 3);
      assert.deepEqual(body.image.exposedPorts, ['8000/tcp']);
      assert.equal(body.image.usedBy.length, 1);
    });

    await t.test('GET /networks 返回子网与已连接容器', async () => {
      const response = await request('/api/plugin/docker/networks');
      const body = await response.json();
      assert.equal(body.networks.length, 1);
      assert.equal(body.networks[0].subnets[0].subnet, '172.20.0.0/16');
      assert.equal(body.networks[0].containers[0].ipv4, '172.20.0.2');
    });

    await t.test('GET /volumes 通过容器挂载反查使用关系', async () => {
      const response = await request('/api/plugin/docker/volumes');
      const body = await response.json();
      assert.equal(body.volumes.length, 1);
      const volume = body.volumes[0];
      assert.equal(volume.name, 'demo_data');
      assert.equal(volume.size, 12 * 1000 * 1000);
      assert.equal(volume.containers.length, 1);
      assert.equal(volume.containers[0].name, 'web-app');
      assert.equal(volume.anonymous, false);
    });

    await t.test('非法 ID 返回 400，未登录返回 401', async () => {
      const bad = await request('/api/plugin/docker/containers/-rf');
      assert.equal(bad.status, 400);

      const anonymous = await fetch(`http://127.0.0.1:${new URL(bad.url).port}/api/plugin/docker/overview`);
      assert.equal(anonymous.status, 401);
    });

    await t.test('没有写操作方法（只读）', async () => {
      for (const method of ['post', 'put', 'patch', 'delete']) {
        const response = await request('/api/plugin/docker/containers/x', { method: method.toUpperCase() });
        assert.equal(response.status, 404, `${method} 不应被注册`);
      }
    });
  });
});

test('Docker 插件后端：daemon 不可用时降级', async (t) => {
  process.env.FAKE_DOCKER_MODE = 'down';
  try {
    await withServer(async (request) => {
      const response = await request('/api/plugin/docker/overview');
      assert.equal(response.status, 200, '降级响应仍应是 200');
      const body = await response.json();
      assert.equal(body.available, false);
      assert.match(body.error, /无法连接 Docker 守护进程/);

      const containers = await (await request('/api/plugin/docker/containers')).json();
      assert.equal(containers.available, false);
    });
  } finally {
    delete process.env.FAKE_DOCKER_MODE;
  }
});
