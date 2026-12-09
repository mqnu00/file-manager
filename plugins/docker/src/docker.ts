/**
 * Docker CLI 传输层。
 *
 * 设计取舍：只依赖 `docker` CLI（execFile，不经 shell），不引入 dockerode 之类的
 * 运行时依赖 —— 插件在宿主 node_modules 中运行，依赖越少越不容易和宿主的 Node
 * 版本 / 原生模块编译环境冲突。只读场景下 CLI 的 `--format '{{json .}}'`
 * 输出稳定且与 daemon 版本解耦，足够覆盖容器/镜像/网络/卷的全部展示需求。
 *
 * 只读约定：本模块只封装查询类命令，不提供任何写操作（run/rm/stop/create...）。
 */
import { execFile, spawn } from 'node:child_process';

const DOCKER_BIN = process.env.FILE_MANAGER_DOCKER_BIN || process.env.DOCKER_BIN || 'docker';

/** 默认单条命令超时：daemon 卡死时快速失败，避免页面长时间转圈 */
const DEFAULT_TIMEOUT = 15_000;
/** stats / 大 JSON 输出放宽到 25s */
const STATS_TIMEOUT = 25_000;
const MAX_BUFFER = 32 * 1024 * 1024;

export type DockerErrorCode =
  | 'cli-missing'
  | 'daemon-unreachable'
  | 'permission-denied'
  | 'timeout'
  | 'command-failed';

export class DockerError extends Error {
  readonly code: DockerErrorCode;
  /** 精简后的 stderr，便于在日志里定位问题 */
  readonly detail?: string;

  constructor(code: DockerErrorCode, message: string, detail?: string) {
    super(message);
    this.name = 'DockerError';
    this.code = code;
    this.detail = detail;
  }
}

interface RunOptions {
  timeout?: number;
  maxBuffer?: number;
}

function shorten(text: string, max = 400): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/** 把 CLI 的原始失败特征翻译成用户能看懂的提示 */
function translateError(err: NodeJS.ErrnoException & { killed?: boolean }, stderr: string): DockerError {
  const code = err.code as string | undefined;
  const message = `${err.message || ''} ${stderr || ''}`;

  if (code === 'ENOENT') {
    return new DockerError(
      'cli-missing',
      `未找到 docker 命令（${DOCKER_BIN}），请确认 Docker CLI 已安装并位于 PATH 中`,
    );
  }
  if (code === 'EACCES') {
    return new DockerError(
      'permission-denied',
      '当前用户无权限访问 Docker socket，请将运行 File Manager 的用户加入 docker 组后重启服务',
      shorten(stderr),
    );
  }
  if (/Cannot connect to the Docker daemon|Is the docker daemon running/i.test(message)) {
    return new DockerError(
      'daemon-unreachable',
      '无法连接 Docker 守护进程，请确认 dockerd 正在运行且 Docker socket 可访问',
      shorten(stderr),
    );
  }
  if (/permission denied/i.test(message)) {
    return new DockerError(
      'permission-denied',
      '当前用户无权限访问 Docker socket，请将运行 File Manager 的用户加入 docker 组后重启服务',
      shorten(stderr),
    );
  }
  if (err.killed || /timed? ?out|context deadline exceeded|SIGTERM/i.test(message)) {
    return new DockerError('timeout', 'Docker 命令执行超时，daemon 可能正忙', shorten(stderr));
  }
  return new DockerError('command-failed', shorten(stderr) || shorten(err.message), shorten(stderr));
}

/** 执行一条只读 docker 命令，返回 stdout */
export function runDocker(args: string[], opts: RunOptions = {}): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    execFile(
      DOCKER_BIN,
      args,
      {
        timeout: opts.timeout ?? DEFAULT_TIMEOUT,
        maxBuffer: opts.maxBuffer ?? MAX_BUFFER,
        encoding: 'utf8',
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        if (err) {
          reject(translateError(err as NodeJS.ErrnoException & { killed?: boolean }, stderr ?? ''));
          return;
        }
        resolve(stdout ?? '');
      },
    );
  });
}

/**
 * 合并 stdout/stderr 执行（用于 `docker logs`：容器 stderr 与 stdout 由 CLI 分流，
 * 分开收集会丢失原始时序）。按到达顺序拼接，足够日志展示使用。
 */
export function runDockerMerged(args: string[], opts: RunOptions = {}): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(DOCKER_BIN, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks: string[] = [];
    let settled = false;
    let stderrOnly = '';

    const timer = setTimeout(() => {
      settled = true;
      child.kill('SIGKILL');
      reject(new DockerError('timeout', 'Docker 命令执行超时，daemon 可能正忙'));
    }, opts.timeout ?? DEFAULT_TIMEOUT);

    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => chunks.push(chunk));
    child.stderr?.on('data', (chunk: string) => {
      chunks.push(chunk);
      stderrOnly += chunk;
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(translateError(err as NodeJS.ErrnoException, stderrOnly));
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve(chunks.join(''));
        return;
      }
      reject(translateError({ message: `exit code ${code}`, code: 'EFAIL' } as NodeJS.ErrnoException, stderrOnly));
    });
  });
}

/* ============================ JSON 解析 ============================ */

/** 解析 `--format '{{json .}}'` 的逐行 JSON 输出（单行坏数据跳过而不是整体失败） */
export function parseJsonLines<T = Record<string, unknown>>(text: string): T[] {
  const rows: T[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      rows.push(JSON.parse(trimmed) as T);
    } catch {
      /* 忽略无法解析的行（如 CLI 版本差异导致的告警文本） */
    }
  }
  return rows;
}

/** 解析单对象 JSON 输出 */
export function parseJsonObject<T = Record<string, unknown>>(text: string): T {
  const trimmed = text.trim();
  if (!trimmed) return {} as T;
  return JSON.parse(trimmed) as T;
}

/** 输出为单个 JSON 数组（docker inspect 系列） */
export function parseJsonArray<T = Record<string, unknown>>(text: string): T[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const parsed: unknown = JSON.parse(trimmed);
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}

/* ============================ 容量单位 ============================ */

const UNIT_FACTORS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  tb: 1e12,
  pb: 1e15,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4,
  pib: 1024 ** 5,
};

/** `39.43MiB` / `1.5GB` / `0B` / `14.3GB (59%)` → 字节数 */
export function parseHumanSize(input: string | null | undefined): number {
  if (!input) return 0;
  const cleaned = String(input).replace(/\s*\([^)]*\)\s*$/, '').trim();
  const match = /^([\d.]+)\s*([a-zA-Z]*)$/.exec(cleaned);
  if (!match) return 0;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return 0;
  const unit = (match[2] || 'b').toLowerCase();
  return Math.round(value * (UNIT_FACTORS[unit] ?? 1));
}

/** `0.47%` → 0.47 */
export function parsePercent(input: string | null | undefined): number {
  if (!input) return 0;
  const value = Number.parseFloat(String(input).replace('%', ''));
  return Number.isFinite(value) ? value : 0;
}

/* ============================ 只读查询命令 ============================ */

export function getVersion(): Promise<Record<string, unknown>> {
  return runDocker(['version', '--format', '{{json .}}']).then(parseJsonObject);
}

export function getInfo(): Promise<Record<string, unknown>> {
  return runDocker(['info', '--format', '{{json .}}'], { timeout: 20_000 }).then(parseJsonObject);
}

/** `docker system df` 汇总行（去重后的大小才准确） */
export function getDiskUsageSummary(): Promise<Array<Record<string, unknown>>> {
  return runDocker(['system', 'df', '--format', '{{json .}}'], { timeout: 20_000 }).then(parseJsonLines);
}

/** 全部容器 ID（含已停止），按创建时间倒序 */
export function listContainerIds(): Promise<string[]> {
  return runDocker(['ps', '-aq', '--no-trunc']).then((out) =>
    out
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  );
}

/** `docker inspect --type container ...`，一次取回全部容器详情 */
export function inspectContainers(ids: string[]): Promise<Array<Record<string, any>>> {
  if (ids.length === 0) return Promise.resolve([]);
  return runDocker(['inspect', '--type', 'container', ...ids], { maxBuffer: 64 * 1024 * 1024 }).then(
    (out) => parseJsonArray(out),
  );
}

export function inspectContainer(id: string): Promise<Record<string, any>> {
  return runDocker(['inspect', '--type', 'container', id]).then((out) => {
    const arr = parseJsonArray<Record<string, any>>(out);
    if (arr.length === 0) throw new DockerError('command-failed', `容器不存在：${id}`);
    return arr[0];
  });
}

export function listImages(): Promise<Array<Record<string, unknown>>> {
  return runDocker(['images', '--no-trunc', '--format', '{{json .}}'], { maxBuffer: 16 * 1024 * 1024 }).then(
    parseJsonLines,
  );
}

export function inspectImage(id: string): Promise<Record<string, any>> {
  return runDocker(['image', 'inspect', id]).then((out) => {
    const arr = parseJsonArray<Record<string, any>>(out);
    if (arr.length === 0) throw new DockerError('command-failed', `镜像不存在：${id}`);
    return arr[0];
  });
}

export function listNetworks(): Promise<Array<Record<string, unknown>>> {
  return runDocker(['network', 'ls', '--format', '{{json .}}']).then(parseJsonLines);
}

/** 一次 inspect 全部网络（含已连接容器与子网） */
export function inspectNetworks(ids: string[]): Promise<Array<Record<string, any>>> {
  if (ids.length === 0) return Promise.resolve([]);
  return runDocker(['network', 'inspect', ...ids], { maxBuffer: 16 * 1024 * 1024 }).then((out) =>
    parseJsonArray(out),
  );
}

export function listVolumes(): Promise<Array<Record<string, unknown>>> {
  return runDocker(['volume', 'ls', '--format', '{{json .}}']).then(parseJsonLines);
}

/** 数据卷使用量与链接数：来自 `docker system df -v` 的 Volumes 明细 */
export async function getVolumeUsage(): Promise<Array<Record<string, unknown>>> {
  const raw = await runDocker(['system', 'df', '-v', '--format', '{{json .}}'], { timeout: 20_000 });
  const parsed = parseJsonObject<Record<string, unknown>>(raw);
  const volumes = parsed.Volumes;
  return Array.isArray(volumes) ? (volumes as Array<Record<string, unknown>>) : [];
}

/** 实时资源占用快照（非流式，一次采样）；传 ids 只采集指定容器 */
export function getStatsSnapshot(ids?: string[]): Promise<Array<Record<string, unknown>>> {
  const args = ['stats', '--no-stream', '--format', '{{json .}}'];
  if (ids && ids.length > 0) args.push(...ids);
  return runDocker(args, {
    timeout: STATS_TIMEOUT,
    maxBuffer: 16 * 1024 * 1024,
  }).then(parseJsonLines);
}

/** 容器日志末尾若干行（stdout/stderr 按时序合并） */
export async function getContainerLogs(id: string, tail: number): Promise<{ logs: string; truncated: boolean }> {
  const safeTail = Math.min(Math.max(Math.trunc(tail) || 200, 1), 1000);
  const logs = await runDockerMerged(['logs', '--tail', String(safeTail), id], { timeout: STATS_TIMEOUT });
  // docker logs 在无 TTY 的容器上不保证行数精确：用行数上限判断是否可能截断
  const lineCount = logs === '' ? 0 : logs.replace(/\n$/, '').split('\n').length;
  return { logs, truncated: lineCount >= safeTail };
}
