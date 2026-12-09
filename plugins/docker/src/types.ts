/**
 * 插件前后端共用的数据结构。
 *
 * 约定：所有 GET 接口在 Docker 不可用（CLI 缺失 / daemon 未运行 / 无权限）时
 * 统一返回 `{ available: false, error }`（HTTP 200），前端只需处理这一种降级形态；
 * 可用时返回 `{ available: true, ...payload }`。
 */

export interface Unavailable {
  available: false;
  error: string;
}

/* ============================ 概览 ============================ */

export interface DockerVersionInfo {
  version: string;
  apiVersion: string;
  minApiVersion: string | null;
  goVersion: string;
  gitCommit: string;
  os: string;
  arch: string;
  kernelVersion: string;
  buildTime: string;
}

export interface DockerDaemonInfo {
  name: string;
  serverVersion: string;
  operatingSystem: string;
  osVersion: string;
  osType: string;
  architecture: string;
  kernelVersion: string;
  cpus: number;
  memTotal: number;
  memTotalHuman: string;
  storageDriver: string;
  loggingDriver: string;
  cgroupDriver: string;
  cgroupVersion: string;
  dockerRootDir: string;
  defaultRuntime: string;
  liveRestoreEnabled: boolean;
  experimentalBuild: boolean;
  securityOptions: string[];
  volumePlugins: string[];
  networkPlugins: string[];
  logPlugins: string[];
  swarm: {
    state: string;
    controlAvailable: boolean;
    nodeId: string;
    managers: number;
  };
  warnings: string[];
}

export interface DiskUsageItem {
  /** 类别：镜像 / 容器 / 数据卷 / 构建缓存 */
  label: string;
  count: number;
  active: number;
  size: number;
  sizeHuman: string;
  reclaimable: number;
  reclaimableHuman: string;
}

export interface DiskUsage {
  items: DiskUsageItem[];
  totalSize: number;
  totalSizeHuman: string;
  totalReclaimable: number;
  totalReclaimableHuman: string;
}

export interface OverviewResp {
  available: true;
  version: DockerVersionInfo;
  info: DockerDaemonInfo;
  counts: {
    containers: number;
    running: number;
    paused: number;
    stopped: number;
    images: number;
    networks: number;
    volumes: number;
  };
  disk: DiskUsage;
  /** 采集耗时（毫秒），便于排查慢查询 */
  elapsedMs: number;
}

/* ============================ 容器 ============================ */

export interface ContainerPort {
  privatePort: number;
  publicPort: number | null;
  type: string;
  hostIp: string | null;
}

export interface ContainerMount {
  type: string;
  /** 命名卷名称（type=volume 时存在） */
  name: string | null;
  source: string;
  destination: string;
  mode: string;
  rw: boolean;
}

export interface ContainerNetwork {
  name: string;
  ipAddress: string;
  gateway: string;
  macAddress: string;
}

export interface ContainerStats {
  cpuPercent: number;
  memUsage: number;
  memLimit: number;
  memPercent: number;
  netRx: number;
  netTx: number;
  blockRead: number;
  blockWrite: number;
  pids: number;
}

export interface ContainerSummary {
  id: string;
  shortId: string;
  name: string;
  image: string;
  imageId: string;
  command: string;
  createdAt: string;
  /** created / running / paused / restarting / exited / dead */
  state: string;
  /** docker ps 语义的可读状态，如 "Up 2 hours (healthy)" */
  status: string;
  /** healthy / unhealthy / starting / null */
  health: string | null;
  restartCount: number;
  exitCode: number;
  ports: ContainerPort[];
  networks: ContainerNetwork[];
  mounts: ContainerMount[];
  labels: Record<string, string>;
  composeProject: string | null;
  composeService: string | null;
  stats: ContainerStats | null;
}

export interface ContainersResp {
  available: true;
  containers: ContainerSummary[];
  /** 本次是否尝试采集实时统计 */
  statsRequested: boolean;
  /** 统计采集失败时的原因（不影响列表返回） */
  statsError?: string;
  elapsedMs: number;
}

export interface HealthLogEntry {
  start: string;
  end: string;
  exitCode: number;
  output: string;
}

export interface ContainerDetail extends ContainerSummary {
  hostname: string;
  user: string;
  workingDir: string;
  entrypoint: string[];
  cmd: string[];
  env: string[];
  restartPolicy: string;
  networkMode: string;
  privileged: boolean;
  startedAt: string;
  finishedAt: string;
  pid: number;
  logPath: string;
  limits: {
    cpus: number | null;
    memory: number | null;
    memorySwap: number | null;
    pidsLimit: number | null;
  };
  healthLog: HealthLogEntry[];
}

export interface ContainerDetailResp {
  available: true;
  container: ContainerDetail;
}

export interface ContainerLogsResp {
  available: true;
  id: string;
  /** 实际返回的行数上限 */
  tail: number;
  logs: string;
  truncated: boolean;
}

/* ============================ 镜像 ============================ */

export interface ImageSummary {
  id: string;
  shortId: string;
  repository: string;
  tag: string;
  /** repository:tag，none 时显示 <none>:<none> */
  name: string;
  digest: string | null;
  createdAt: string;
  createdSince: string;
  size: number;
  sizeHuman: string;
  containers: number;
  dangling: boolean;
}

export interface ImagesResp {
  available: true;
  images: ImageSummary[];
  elapsedMs: number;
}

export interface ImageDetail extends ImageSummary {
  repoTags: string[];
  repoDigests: string[];
  architecture: string;
  os: string;
  author: string;
  entrypoint: string[];
  cmd: string[];
  env: string[];
  exposedPorts: string[];
  workingDir: string;
  user: string;
  labels: Record<string, string>;
  layers: number;
  usedBy: { id: string; shortId: string; name: string; state: string }[];
}

export interface ImageDetailResp {
  available: true;
  image: ImageDetail;
}

/* ============================ 网络 ============================ */

export interface NetworkContainer {
  id: string;
  shortId: string;
  name: string;
  ipv4: string;
  ipv6: string;
  mac: string;
}

export interface NetworkInfo {
  id: string;
  shortId: string;
  name: string;
  driver: string;
  scope: string;
  created: string;
  internal: boolean;
  ipv6: boolean;
  attachable: boolean;
  ingress: boolean;
  subnets: { subnet: string; gateway: string }[];
  containers: NetworkContainer[];
  labels: Record<string, string>;
  options: Record<string, string>;
  composeProject: string | null;
}

export interface NetworksResp {
  available: true;
  networks: NetworkInfo[];
  elapsedMs: number;
}

/* ============================ 数据卷 ============================ */

export interface VolumeContainer {
  name: string;
  destination: string;
  mode: string;
}

export interface VolumeInfo {
  name: string;
  driver: string;
  scope: string;
  mountpoint: string;
  size: number | null;
  sizeHuman: string | null;
  links: number;
  labels: Record<string, string>;
  containers: VolumeContainer[];
  /** Docker 自动创建的匿名卷（名称为 64 位十六进制） */
  anonymous: boolean;
}

export interface VolumesResp {
  available: true;
  volumes: VolumeInfo[];
  elapsedMs: number;
}

export type ApiResp<T> = T | Unavailable;
