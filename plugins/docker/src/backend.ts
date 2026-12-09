/**
 * Docker 插件后端：只读查询接口。
 *
 * 路由全部挂在 /api/plugin/docker 下，全部走宿主鉴权中间件。
 * 设计为「永不 500 的只读探针」：Docker 不可用时统一返回
 * `{ available: false, error }`（HTTP 200），前端只需处理一种降级形态。
 *
 * 只读：本文件不注册任何 POST/PUT/PATCH/DELETE 路由。
 */
import type { BackendPluginContext, Request, Response } from '@mqn00/file-manager/plugin';
import * as docker from './docker';
import * as map from './map';
import type {
  ContainerDetailResp,
  ContainerLogsResp,
  ContainerStats,
  ContainersResp,
  ImageDetailResp,
  ImagesResp,
  NetworksResp,
  OverviewResp,
  VolumesResp,
} from './types';

/** config.yml 中的插件键（也是 routes/页面路径里的标识） */
const PLUGIN_KEY = 'docker';
const LOG_TAG = 'docker';
/** 列表接口缓存时长：吸收「自动刷新 + 多标签页 + 快速切页」造成的重复采集 */
const CACHE_TTL = 2000;

interface PluginSettings {
  logsTail: number;
  showStats: boolean;
  refreshInterval: number;
}

type Handler = (req: Request, res: Response) => Promise<void>;

/** 参数校验类错误：以 HTTP 4xx 返回，不伪装成「Docker 不可用」 */
class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** 容器/镜像 ID 校验：允许 sha256: 前缀与短 ID，拒绝任何可能被当作 CLI 选项的输入 */
const ID_RE = /^(sha256:)?[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,190}$/;

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.trunc(parsed), min), max);
}

export const install = (ctx: BackendPluginContext): void => {
  const router = ctx.express.Router();
  const cache = new Map<string, { at: number; value: unknown }>();

  /**
   * 首次加载时把默认配置写进 config.yml，让配置项在配置文件中自解释。
   * 只要三个键中有一个已存在就不再覆盖（视为用户已接管配置）。
   */
  function ensureConfigDefaults(): void {
    try {
      const plugins = (ctx.config.get() as { plugins?: Record<string, Record<string, unknown>> }).plugins ?? {};
      const raw = plugins[PLUGIN_KEY] ?? {};
      const managed = ['refreshInterval', 'logsTail', 'showStats'];
      if (managed.some((key) => raw[key] !== undefined)) return;
      ctx.config.updatePlugin(PLUGIN_KEY, { refreshInterval: 10, logsTail: 200, showStats: true });
      ctx.utils.logger.log('INFO', LOG_TAG, '已写入默认配置（refreshInterval / logsTail / showStats）');
    } catch (error) {
      // 配置写入失败不应阻塞插件加载：默认值在 readSettings 内仍会生效
      ctx.utils.logger.log('WARNING', LOG_TAG, `写入默认配置失败：${(error as Error).message}`);
    }
  }

  function readSettings(): PluginSettings {
    const plugins = (ctx.config.get() as { plugins?: Record<string, Record<string, unknown>> }).plugins ?? {};
    const raw = plugins[PLUGIN_KEY] ?? {};
    return {
      logsTail: clampInt(raw.logsTail, 200, 1, 1000),
      showStats: raw.showStats !== false,
      refreshInterval: clampInt(raw.refreshInterval, 10, 0, 3600),
    };
  }

  /** 带 TTL 的读取缓存：并发请求合并为一次采集，只缓存成功结果 */
  const inFlight = new Map<string, Promise<unknown>>();

  async function cached<T>(key: string, ttl: number, loader: () => Promise<T>): Promise<T> {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.value as T;

    const pending = inFlight.get(key);
    if (pending) return pending as Promise<T>;

    const task = loader()
      .then((value) => {
        if (cache.size > 200) cache.clear();
        cache.set(key, { at: Date.now(), value });
        inFlight.delete(key);
        return value;
      })
      .catch((error) => {
        inFlight.delete(key);
        throw error;
      });
    inFlight.set(key, task);
    return task;
  }

  /** 全部容器的 inspect 结果（列表/镜像反查/卷反查共用，避免重复采集） */
  function inspectAllContainers(): Promise<Array<Record<string, any>>> {
    return cached('containers:raw', 3000, async () => {
      const ids = await docker.listContainerIds();
      return docker.inspectContainers(ids);
    });
  }

  /** 统一异常出口：Docker 层面的不可用 → available:false；其余 → 500 */
  function handle(route: Handler) {
    return async (req: Request, res: Response) => {
      try {
        await route(req, res);
      } catch (error) {
        const err = error as Error;
        if (err instanceof HttpError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        if (err instanceof docker.DockerError) {
          ctx.utils.logger.log('WARNING', LOG_TAG, `Docker 不可用（${req.method} ${req.originalUrl}）：${err.message}`);
          res.json({ available: false, error: err.message });
          return;
        }
        ctx.utils.logger.log('ERROR', LOG_TAG, `${req.method} ${req.originalUrl} 失败：${err.message}`);
        res.status(500).json({ error: err.message || 'Docker 查询失败' });
      }
    };
  }

  function assertId(value: string, label: string) {
    if (!ID_RE.test(value)) {
      throw new HttpError(400, `非法的${label}标识：${value}`);
    }
  }

  /* ------------------------------ 设置与探活 ------------------------------ */

  router.get(
    '/settings',
    ctx.middleware.auth,
    handle(async (_req, res) => {
      res.json({ available: true, settings: readSettings() });
    }),
  );

  router.get(
    '/health',
    ctx.middleware.auth,
    handle(async (_req, res) => {
      const startedAt = Date.now();
      const version = await docker.getVersion();
      res.json({
        available: true,
        version: map.mapVersion(version),
        elapsedMs: Date.now() - startedAt,
      });
    }),
  );

  /* ------------------------------ 概览 ------------------------------ */

  router.get(
    '/overview',
    ctx.middleware.auth,
    handle(async (_req, res) => {
      const startedAt = Date.now();
      const [version, info, dfRows, networks, volumes] = await Promise.all([
        docker.getVersion(),
        docker.getInfo(),
        docker.getDiskUsageSummary(),
        docker.listNetworks(),
        docker.listVolumes(),
      ]);

      const mappedInfo = map.mapInfo(info);
      const payload: OverviewResp = map.buildOverview(
        map.mapVersion(version),
        mappedInfo,
        {
          containers: Number(info.Containers ?? 0),
          running: Number(info.ContainersRunning ?? 0),
          paused: Number(info.ContainersPaused ?? 0),
          stopped: Number(info.ContainersStopped ?? 0),
          images: Number(info.Images ?? 0),
          networks: networks.length,
          volumes: volumes.length,
        },
        map.mapDiskUsage(dfRows),
        Date.now() - startedAt,
      );
      res.json(payload);
    }),
  );

  /* ------------------------------ 容器 ------------------------------ */

  router.get(
    '/containers',
    ctx.middleware.auth,
    handle(async (req, res) => {
      const startedAt = Date.now();
      const settings = readSettings();
      const statsRequested = String(req.query.stats ?? '') === '1' || (req.query.stats === undefined && settings.showStats);

      const payload: ContainersResp = await cached(`containers:${statsRequested}`, CACHE_TTL, async () => {
        // stats 采样自带约 2s 的两次采样开销：与 inspect 并行，避免串行叠加耗时
        const statsTask: Promise<Array<Record<string, unknown>>> | null = statsRequested
          ? docker.getStatsSnapshot().catch(() => [])
          : null;
        const raw = await inspectAllContainers();
        const statsRows = statsTask ? await statsTask : [];

        let statsById = new Map<string, ContainerStats>();
        let statsError: string | undefined;
        if (statsRequested) {
          if (statsRows.length === 0) {
            const hasRunning = raw.some((item) => item?.State?.Running === true);
            if (hasRunning) statsError = '实时资源采集失败（docker stats 无输出）';
          } else {
            statsById = new Map(
              statsRows.map((row) => [String(row.ID ?? ''), map.mapContainerStats(row)] as const),
            );
          }
        }

        const containers = raw.map((item) => {
          const id = String(item?.Id ?? '');
          const stats = statsById.get(id) ?? statsById.get(id.slice(0, 12)) ?? null;
          return map.mapContainerSummary(item, stats);
        });

        return {
          available: true,
          containers,
          statsRequested,
          ...(statsError ? { statsError } : {}),
          elapsedMs: Date.now() - startedAt,
        } satisfies ContainersResp;
      });

      res.json(payload);
    }),
  );

  router.get(
    '/containers/:id',
    ctx.middleware.auth,
    handle(async (req, res) => {
      const id = String(req.params.id ?? '');
      assertId(id, '容器');
      const raw = await docker.inspectContainer(id);

      let stats: ContainerStats | null = null;
      if (raw?.State?.Running === true) {
        try {
          const rows = await docker.getStatsSnapshot([id]);
          stats = rows.length > 0 ? map.mapContainerStats(rows[0]) : null;
        } catch {
          /* 容器刚退出或 daemon 忙：详情仍可展示，统计留空 */
        }
      }

      const payload: ContainerDetailResp = {
        available: true,
        container: map.mapContainerDetail(raw, stats),
      };
      res.json(payload);
    }),
  );

  router.get(
    '/containers/:id/logs',
    ctx.middleware.auth,
    handle(async (req, res) => {
      const id = String(req.params.id ?? '');
      assertId(id, '容器');
      const settings = readSettings();
      const tail = clampInt(req.query.tail, settings.logsTail, 1, 1000);
      const { logs, truncated } = await docker.getContainerLogs(id, tail);
      const payload: ContainerLogsResp = { available: true, id, tail, logs, truncated };
      res.json(payload);
    }),
  );

  /* ------------------------------ 镜像 ------------------------------ */

  router.get(
    '/images',
    ctx.middleware.auth,
    handle(async (_req, res) => {
      const startedAt = Date.now();
      const payload: ImagesResp = await cached('images', CACHE_TTL, async () => {
        // `docker images` 的 Containers 字段恒为 N/A，使用数只能按容器的 Image 字段反查
        const [rows, containers] = await Promise.all([
          docker.listImages(),
          inspectAllContainers().catch(() => [] as Array<Record<string, any>>),
        ]);

        const usage = new Map<string, number>();
        for (const container of containers) {
          const imageId = String(container?.Image ?? '');
          if (imageId) usage.set(imageId, (usage.get(imageId) ?? 0) + 1);
        }

        const images = rows.map((row) => {
          const summary = map.mapImageSummary(row);
          return { ...summary, containers: usage.get(summary.id) ?? 0 };
        });
        // 默认顺序对齐 `docker images`：命名镜像按仓库名，悬空镜像排最后；细分排序交给前端表头
        images.sort((a, b) => Number(a.dangling) - Number(b.dangling) || a.name.localeCompare(b.name));
        return { available: true as const, images, elapsedMs: Date.now() - startedAt };
      });
      res.json(payload);
    }),
  );

  router.get(
    '/images/:id',
    ctx.middleware.auth,
    handle(async (req, res) => {
      const id = String(req.params.id ?? '');
      assertId(id, '镜像');
      const [raw, all] = await Promise.all([docker.inspectImage(id), inspectAllContainers()]);

      const usedBy = all
        .filter((item) => {
          const imageId = String(item?.Image ?? '');
          const imageName = String(item?.Config?.Image ?? '');
          return imageId === raw.Id || imageId === id || imageName === id || imageName === String(raw.Id);
        })
        .map((item) => ({
          id: String(item?.Id ?? ''),
          shortId: String(item?.Id ?? '').replace(/^sha256:/, '').slice(0, 12),
          name: String(item?.Name ?? '').replace(/^\//, ''),
          state: String(item?.State?.Status ?? 'unknown'),
        }));

      const payload: ImageDetailResp = { available: true, image: map.mapImageDetail(raw, usedBy) };
      res.json(payload);
    }),
  );

  /* ------------------------------ 网络 ------------------------------ */

  router.get(
    '/networks',
    ctx.middleware.auth,
    handle(async (_req, res) => {
      const startedAt = Date.now();
      const payload: NetworksResp = await cached('networks', CACHE_TTL, async () => {
        const rows = await docker.listNetworks();
        const ids = rows.map((row) => String(row.ID ?? '')).filter(Boolean);
        const details = await docker.inspectNetworks(ids);
        const networks = details.map((item) => map.mapNetwork(item));
        networks.sort((a, b) => a.name.localeCompare(b.name));
        return { available: true as const, networks, elapsedMs: Date.now() - startedAt };
      });
      res.json(payload);
    }),
  );

  /* ------------------------------ 数据卷 ------------------------------ */

  router.get(
    '/volumes',
    ctx.middleware.auth,
    handle(async (_req, res) => {
      const startedAt = Date.now();
      const payload: VolumesResp = await cached('volumes', CACHE_TTL, async () => {
        const [rows, usageRows, containers] = await Promise.all([
          docker.listVolumes(),
          docker.getVolumeUsage().catch(() => [] as Array<Record<string, unknown>>),
          inspectAllContainers().catch(() => [] as Array<Record<string, any>>),
        ]);

        const usageByName = new Map(usageRows.map((row) => [String(row.Name ?? ''), row] as const));
        const usageByVolume = map.buildVolumeUsageIndex(containers);

        const volumes = rows.map((row) => {
          const name = String(row.Name ?? '');
          return map.mapVolume(row, usageByName.get(name), usageByVolume.get(name) ?? []);
        });
        volumes.sort((a, b) => (b.size ?? 0) - (a.size ?? 0) || a.name.localeCompare(b.name));

        return { available: true as const, volumes, elapsedMs: Date.now() - startedAt };
      });
      res.json(payload);
    }),
  );

  ensureConfigDefaults();
  ctx.app.use('/api/plugin/docker', router);
  ctx.utils.logger.log('INFO', LOG_TAG, 'Docker 只读管理插件已挂载到 /api/plugin/docker');
};
