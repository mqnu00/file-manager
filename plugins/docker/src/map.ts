/**
 * docker inspect / ls 原始 JSON → 插件 API 结构的映射层。
 *
 * 只做形状归一化与兜底，不做业务判断；所有字段访问都按"可能缺失"处理，
 * 因为 docker CLI 输出在不同 daemon 版本间存在细微差异。
 */
import { parseHumanSize, parsePercent } from './docker';
import type {
  ContainerDetail,
  ContainerMount,
  ContainerNetwork,
  ContainerPort,
  ContainerStats,
  ContainerSummary,
  DiskUsage,
  DiskUsageItem,
  DockerDaemonInfo,
  DockerVersionInfo,
  HealthLogEntry,
  ImageDetail,
  ImageSummary,
  NetworkInfo,
  OverviewResp,
  VolumeContainer,
  VolumeInfo,
} from './types';

type Raw = Record<string, any>;

/* ============================ 通用工具 ============================ */

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  const digits = index === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[index]}`;
}

/** 毫秒 → "2 小时 5 分钟" 风格的中文时长 */
export function humanDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 秒';
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} 天`);
  if (hours > 0) parts.push(`${hours} 小时`);
  if (minutes > 0) parts.push(`${minutes} 分钟`);
  if (parts.length === 0) parts.push(`${seconds} 秒`);
  return parts.slice(0, 2).join(' ');
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function record(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = typeof val === 'string' ? val : JSON.stringify(val);
  }
  return out;
}

function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function shortId(id: string): string {
  return id.replace(/^sha256:/, '').slice(0, 12);
}

/** `2026-12-08T07:52:31.123456789Z` → 可读时间；无效值原样返回 */
function isoOrRaw(value: unknown): string {
  const raw = str(value);
  if (!raw) return '';
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? raw : new Date(parsed).toISOString();
}

/* ============================ 版本 / 守护进程 ============================ */

export function mapVersion(raw: Raw): DockerVersionInfo {
  const server = (raw.Server ?? {}) as Raw;
  return {
    version: str(server.Version, 'unknown'),
    apiVersion: str(server.ApiVersion, 'unknown'),
    minApiVersion: typeof server.MinAPIVersion === 'string' ? server.MinAPIVersion : null,
    goVersion: str(server.GoVersion),
    gitCommit: str(server.GitCommit).slice(0, 12),
    os: str(server.Os),
    arch: str(server.Arch),
    kernelVersion: str(server.KernelVersion),
    buildTime: str(server.BuildTime),
  };
}

export function mapInfo(raw: Raw): DockerDaemonInfo {
  const swarm = (raw.Swarm ?? {}) as Raw;
  const plugins = (raw.Plugins ?? {}) as Raw;
  const memTotal = num(raw.MemTotal) ?? 0;
  return {
    name: str(raw.Name, 'docker'),
    serverVersion: str(raw.ServerVersion, 'unknown'),
    operatingSystem: str(raw.OperatingSystem, 'unknown'),
    osVersion: str(raw.OSVersion),
    osType: str(raw.OSType),
    architecture: str(raw.Architecture),
    kernelVersion: str(raw.KernelVersion),
    cpus: num(raw.NCPU) ?? 0,
    memTotal,
    memTotalHuman: formatBytes(memTotal),
    storageDriver: str(raw.Driver, 'unknown'),
    loggingDriver: str(raw.LoggingDriver, 'unknown'),
    cgroupDriver: str(raw.CgroupDriver, 'unknown'),
    cgroupVersion: str(raw.CgroupVersion, 'unknown'),
    dockerRootDir: str(raw.DockerRootDir),
    defaultRuntime: str(raw.DefaultRuntime),
    liveRestoreEnabled: raw.LiveRestoreEnabled === true,
    experimentalBuild: raw.ExperimentalBuild === true,
    securityOptions: strList(raw.SecurityOptions),
    volumePlugins: strList(plugins.Volume),
    networkPlugins: strList(plugins.Network),
    logPlugins: strList(plugins.Log),
    swarm: {
      state: str(swarm.LocalNodeState, 'inactive'),
      controlAvailable: swarm.ControlAvailable === true,
      nodeId: str(swarm.NodeID),
      managers: Array.isArray(swarm.RemoteManagers) ? swarm.RemoteManagers.length : 0,
    },
    warnings: strList(raw.Warnings),
  };
}

const DF_LABELS: Record<string, string> = {
  Images: '镜像',
  Containers: '容器',
  'Local Volumes': '数据卷',
  'Build Cache': '构建缓存',
};

export function mapDiskUsage(rows: Array<Record<string, unknown>>): DiskUsage {
  const items: DiskUsageItem[] = rows.map((row) => {
    const type = str(row.Type);
    const size = parseHumanSize(str(row.Size));
    const reclaimable = parseHumanSize(str(row.Reclaimable));
    const active = Number.parseInt(str(row.Active, '0'), 10);
    const count = Number.parseInt(str(row.TotalCount, '0'), 10);
    return {
      label: DF_LABELS[type] ?? type ?? '未知',
      count: Number.isFinite(count) ? count : 0,
      active: Number.isFinite(active) ? active : 0,
      size,
      sizeHuman: formatBytes(size),
      reclaimable,
      reclaimableHuman: formatBytes(reclaimable),
    };
  });

  const totalSize = items.reduce((sum, item) => sum + item.size, 0);
  const totalReclaimable = items.reduce((sum, item) => sum + item.reclaimable, 0);
  return {
    items,
    totalSize,
    totalSizeHuman: formatBytes(totalSize),
    totalReclaimable,
    totalReclaimableHuman: formatBytes(totalReclaimable),
  };
}

/* ============================ 容器 ============================ */

export function mapContainerStats(row: Record<string, unknown>): ContainerStats {
  const [memUsedRaw = '', memLimitRaw = ''] = str(row.MemUsage).split('/');
  const [netRxRaw = '', netTxRaw = ''] = str(row.NetIO).split('/');
  const [blockReadRaw = '', blockWriteRaw = ''] = str(row.BlockIO).split('/');
  return {
    cpuPercent: parsePercent(str(row.CPUPerc)),
    memUsage: parseHumanSize(memUsedRaw.trim()),
    memLimit: parseHumanSize(memLimitRaw.trim()),
    memPercent: parsePercent(str(row.MemPerc)),
    netRx: parseHumanSize(netRxRaw.trim()),
    netTx: parseHumanSize(netTxRaw.trim()),
    blockRead: parseHumanSize(blockReadRaw.trim()),
    blockWrite: parseHumanSize(blockWriteRaw.trim()),
    pids: Number.parseInt(str(row.PIDs, '0'), 10) || 0,
  };
}

function mapPorts(networkSettings: Raw): ContainerPort[] {
  const ports = (networkSettings.Ports ?? {}) as Record<string, unknown>;
  // 同一端口会同时出现 IPv4(0.0.0.0) 与 IPv6(::) 两条绑定，展示层去重并优先保留 IPv4
  const deduped = new Map<string, ContainerPort>();
  const result: ContainerPort[] = [];
  for (const [key, bindings] of Object.entries(ports)) {
    const [portText = '', type = 'tcp'] = key.split('/');
    const privatePort = Number.parseInt(portText, 10);
    if (!Number.isFinite(privatePort)) continue;
    if (Array.isArray(bindings) && bindings.length > 0) {
      for (const binding of bindings as Raw[]) {
        const hostPort = Number.parseInt(str(binding?.HostPort), 10);
        const entry: ContainerPort = {
          privatePort,
          publicPort: Number.isFinite(hostPort) ? hostPort : null,
          type,
          hostIp: str(binding?.HostIp) || null,
        };
        const key = `${entry.privatePort}/${entry.type}/${entry.publicPort ?? 'exposed'}`;
        const existing = deduped.get(key);
        if (!existing) {
          deduped.set(key, entry);
        } else if (existing.hostIp === '::' && entry.hostIp && entry.hostIp !== '::') {
          deduped.set(key, entry); // IPv4 绑定更直观，替换 IPv6 重复项
        }
      }
    } else {
      const entry: ContainerPort = { privatePort, publicPort: null, type, hostIp: null };
      deduped.set(`${privatePort}/${type}/exposed`, entry);
    }
  }
  result.push(...deduped.values());
  return result.sort((a, b) => a.privatePort - b.privatePort || (a.publicPort ?? 0) - (b.publicPort ?? 0));
}

function mapNetworks(networkSettings: Raw): ContainerNetwork[] {
  const networks = (networkSettings.Networks ?? {}) as Record<string, Raw>;
  return Object.entries(networks).map(([name, config]) => ({
    name,
    ipAddress: str(config?.IPAddress),
    gateway: str(config?.Gateway),
    macAddress: str(config?.MacAddress),
  }));
}

function mapMounts(rawMounts: unknown): ContainerMount[] {
  if (!Array.isArray(rawMounts)) return [];
  return (rawMounts as Raw[]).map((mount) => ({
    type: str(mount?.Type, 'volume'),
    name: str(mount?.Name) || null,
    source: str(mount?.Source),
    destination: str(mount?.Destination),
    mode: str(mount?.Mode, 'rw'),
    rw: mount?.RW !== false,
  }));
}

function mapHealth(state: Raw): string | null {
  const health = state?.Health as Raw | undefined;
  return health && typeof health.Status === 'string' ? health.Status : null;
}

/** 由 inspect 数据推导 docker ps 风格的状态文案 */
function describeStatus(state: Raw, startedAt: string, finishedAt: string, health: string | null): string {
  const status = str(state?.Status, 'unknown');
  const now = Date.now();

  if (status === 'running' || status === 'paused') {
    const started = Date.parse(startedAt);
    const uptime = Number.isNaN(started) ? '' : humanDuration(now - started);
    const suffix = status === 'paused' ? ' (已暂停)' : health ? ` (${health})` : '';
    return `运行中 ${uptime}${suffix}`.replace(/\s+$/, '');
  }
  if (status === 'restarting') return '重启中';
  if (status === 'exited' || status === 'dead') {
    const finished = Date.parse(finishedAt);
    const ago = Number.isNaN(finished) ? '' : ` · ${humanDuration(now - finished)}前`;
    return `已退出 (${num(state?.ExitCode) ?? 0})${ago}`;
  }
  if (status === 'created') return '已创建';
  return status;
}

function baseContainer(raw: Raw, stats: ContainerStats | null): ContainerSummary {
  const state = (raw.State ?? {}) as Raw;
  const config = (raw.Config ?? {}) as Raw;
  const networkSettings = (raw.NetworkSettings ?? {}) as Raw;
  const labels = record(config.Labels);
  const id = str(raw.Id);
  const startedAt = isoOrRaw(state.StartedAt);
  const finishedAt = isoOrRaw(state.FinishedAt);
  const health = mapHealth(state);

  const cmdParts = strList(config.Cmd);
  const entrypoint = strList(config.Entrypoint);
  const command = cmdParts.length > 0 ? cmdParts.join(' ') : [str(raw.Path), ...strList(raw.Args)].filter(Boolean).join(' ');

  return {
    id,
    shortId: shortId(id),
    name: str(raw.Name).replace(/^\//, ''),
    image: str(config.Image, 'unknown'),
    imageId: str(raw.Image),
    command: command || entrypoint.join(' '),
    createdAt: isoOrRaw(raw.Created),
    state: str(state.Status, 'unknown'),
    status: describeStatus(state, startedAt, finishedAt, health),
    health,
    restartCount: num(raw.RestartCount) ?? 0,
    exitCode: num(state.ExitCode) ?? 0,
    ports: mapPorts(networkSettings),
    networks: mapNetworks(networkSettings),
    mounts: mapMounts(raw.Mounts),
    labels,
    composeProject: labels['com.docker.compose.project'] ?? null,
    composeService: labels['com.docker.compose.service'] ?? null,
    stats,
  };
}

export function mapContainerSummary(raw: Raw, stats: ContainerStats | null): ContainerSummary {
  return baseContainer(raw, stats);
}

export function mapContainerDetail(raw: Raw, stats: ContainerStats | null): ContainerDetail {
  const state = (raw.State ?? {}) as Raw;
  const config = (raw.Config ?? {}) as Raw;
  const hostConfig = (raw.HostConfig ?? {}) as Raw;
  const healthLog = Array.isArray(state.Health?.Log) ? (state.Health!.Log as Raw[]) : [];
  const nanoCpus = num(hostConfig.NanoCpus);

  return {
    ...baseContainer(raw, stats),
    hostname: str(config.Hostname),
    user: str(config.User),
    workingDir: str(config.WorkingDir),
    entrypoint: strList(config.Entrypoint),
    cmd: strList(config.Cmd),
    env: strList(config.Env),
    restartPolicy: str((hostConfig.RestartPolicy as Raw)?.Name, 'no') || 'no',
    networkMode: str(hostConfig.NetworkMode),
    privileged: hostConfig.Privileged === true,
    startedAt: isoOrRaw(state.StartedAt),
    finishedAt: isoOrRaw(state.FinishedAt),
    pid: num(state.Pid) ?? 0,
    logPath: str(raw.LogPath),
    limits: {
      cpus: nanoCpus && nanoCpus > 0 ? Number((nanoCpus / 1e9).toFixed(2)) : null,
      memory: num(hostConfig.Memory) || null,
      memorySwap: num(hostConfig.MemorySwap) || null,
      pidsLimit: num(hostConfig.PidsLimit) || null,
    },
    healthLog: healthLog.slice(-20).map<HealthLogEntry>((entry) => ({
      start: isoOrRaw(entry.Start),
      end: isoOrRaw(entry.End),
      exitCode: num(entry.ExitCode) ?? 0,
      output: str(entry.Output).trim().slice(0, 500),
    })),
  };
}

/* ============================ 镜像 ============================ */

export function mapImageSummary(row: Record<string, unknown>): ImageSummary {
  const id = str(row.ID);
  const repository = str(row.Repository, '<none>');
  const tag = str(row.Tag, '<none>');
  const size = parseHumanSize(str(row.Size));
  const dangling = repository === '<none>' && tag === '<none>';
  const containers = Number.parseInt(str(row.Containers, '0'), 10);
  const digest = str(row.Digest);

  return {
    id,
    shortId: shortId(id),
    repository,
    tag,
    name: dangling ? '<none>:<none>' : `${repository}:${tag}`,
    digest: digest && digest !== '<none>' ? digest : null,
    createdAt: isoOrRaw(row.CreatedAt),
    createdSince: str(row.CreatedSince),
    size,
    sizeHuman: formatBytes(size),
    containers: Number.isFinite(containers) ? containers : 0,
    dangling,
  };
}

export function mapImageDetail(
  raw: Raw,
  usedBy: Array<{ id: string; shortId: string; name: string; state: string }>,
): ImageDetail {
  const config = (raw.Config ?? {}) as Raw;
  const repoTags = strList(raw.RepoTags);
  const primaryTag = repoTags.find((tag) => tag !== '<none>:<none>') ?? '<none>:<none>';
  const [repository = '<none>', tag = '<none>'] = primaryTag.split(':');
  const size = num(raw.Size) ?? 0;
  const layers = Array.isArray(raw.RootFS?.Layers) ? (raw.RootFS.Layers as unknown[]).length : 0;
  const id = str(raw.Id);
  const exposed = Object.keys((config.ExposedPorts ?? {}) as Record<string, unknown>);

  return {
    id,
    shortId: shortId(id),
    repository,
    tag,
    name: primaryTag,
    digest: strList(raw.RepoDigests)[0] ?? null,
    createdAt: isoOrRaw(raw.Created),
    createdSince: '',
    size,
    sizeHuman: formatBytes(size),
    containers: usedBy.length,
    dangling: primaryTag === '<none>:<none>',
    repoTags,
    repoDigests: strList(raw.RepoDigests),
    architecture: str(raw.Architecture),
    os: str(raw.Os),
    author: str(raw.Author),
    entrypoint: strList(config.Entrypoint),
    cmd: strList(config.Cmd),
    env: strList(config.Env),
    exposedPorts: exposed,
    workingDir: str(config.WorkingDir),
    user: str(config.User),
    labels: record(config.Labels),
    layers,
    usedBy,
  };
}

/* ============================ 网络 ============================ */

export function mapNetwork(raw: Raw): NetworkInfo {
  const ipam = (raw.IPAM ?? {}) as Raw;
  const ipamConfig = Array.isArray(ipam.Config) ? (ipam.Config as Raw[]) : [];
  const containers = (raw.Containers ?? {}) as Record<string, Raw>;
  const labels = record(raw.Labels);
  const id = str(raw.Id);

  return {
    id,
    shortId: shortId(id),
    name: str(raw.Name),
    driver: str(raw.Driver, 'unknown'),
    scope: str(raw.Scope, 'local'),
    created: isoOrRaw(raw.Created),
    internal: raw.Internal === true,
    ipv6: raw.EnableIPv6 === true,
    attachable: raw.Attachable === true,
    ingress: raw.Ingress === true,
    subnets: ipamConfig.map((config) => ({
      subnet: str(config.Subnet),
      gateway: str(config.Gateway),
    })),
    containers: Object.entries(containers).map(([containerId, info]) => ({
      id: containerId,
      shortId: shortId(containerId),
      name: str(info?.Name),
      ipv4: str(info?.IPv4Address).split('/')[0] ?? '',
      ipv6: str(info?.IPv6Address).split('/')[0] ?? '',
      mac: str(info?.MacAddress),
    })),
    labels,
    options: record(raw.Options),
    composeProject: labels['com.docker.compose.project'] ?? null,
  };
}

/* ============================ 数据卷 ============================ */

export function mapVolume(
  row: Record<string, unknown>,
  usage: Record<string, unknown> | undefined,
  containers: VolumeContainer[],
): VolumeInfo {
  const name = str(row.Name);
  const sizeRaw = usage ? str(usage.Size) : str(row.Size);
  const hasSize = sizeRaw && sizeRaw !== 'N/A';
  const size = hasSize ? parseHumanSize(sizeRaw) : null;
  const linksRaw = usage ? str(usage.Links) : str(row.Links);
  const links = Number.parseInt(linksRaw, 10);

  return {
    name,
    driver: str(row.Driver, 'local'),
    scope: str(row.Scope, 'local'),
    mountpoint: str(row.Mountpoint),
    size,
    sizeHuman: size === null ? null : formatBytes(size),
    links: Number.isFinite(links) ? links : containers.length,
    labels: record(row.Labels),
    containers,
    anonymous: /^[0-9a-f]{64}$/.test(name),
  };
}

/**
 * 从容器 inspect 结果反查「卷 → 使用它的容器」。
 *
 * 注意不能用 `docker ps --format '{{.Mounts}}'`：该字段会被 docker 截断成
 * `monitor_influx…` 之类的省略形式，无法可靠还原卷名。
 */
export function buildVolumeUsageIndex(
  containers: Raw[],
): Map<string, Array<{ name: string; destination: string; mode: string }>> {
  const index = new Map<string, Array<{ name: string; destination: string; mode: string }>>();
  for (const container of containers) {
    const name = str(container?.Name).replace(/^\//, '');
    const mounts = Array.isArray(container?.Mounts) ? (container.Mounts as Raw[]) : [];
    for (const mount of mounts) {
      if (str(mount?.Type) !== 'volume') continue;
      const volumeName = str(mount?.Name);
      if (!volumeName) continue;
      const list = index.get(volumeName) ?? [];
      list.push({
        name,
        destination: str(mount?.Destination),
        mode: mount?.RW === false ? 'ro' : 'rw',
      });
      index.set(volumeName, list);
    }
  }
  return index;
}

export function buildOverview(
  version: DockerVersionInfo,
  info: DockerDaemonInfo,
  counts: OverviewResp['counts'],
  disk: DiskUsage,
  elapsedMs: number,
): OverviewResp {
  return { available: true, version, info, counts, disk, elapsedMs };
}
