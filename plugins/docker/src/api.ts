/**
 * 后端接口封装（基于宿主注入的 axios 实例，baseURL 已为 `/api`）。
 *
 * 所有方法在失败时抛出带中文消息的 Error；`available: false` 的降级响应
 * 由调用方判断（不抛异常，便于页面展示「Docker 不可用」而非红色报错）。
 */
import type {
  ApiResp,
  ContainerDetailResp,
  ContainerLogsResp,
  ContainersResp,
  ImageDetailResp,
  ImagesResp,
  NetworksResp,
  OverviewResp,
  Unavailable,
  VolumesResp,
} from './types';

export interface PluginSettings {
  logsTail: number;
  showStats: boolean;
  refreshInterval: number;
}

export interface HealthResp {
  available: true;
  version: {
    version: string;
    apiVersion: string;
    os: string;
    arch: string;
    kernelVersion: string;
  };
  elapsedMs: number;
}

export function createDockerApi(ctx: any) {
  const instance = ctx.api.instance;

  async function get<T>(path: string, params?: Record<string, unknown>): Promise<T> {
    try {
      const response = await instance.get(`/plugin/docker${path}`, { params });
      return response.data as T;
    } catch (error: any) {
      const message =
        error?.response?.data?.error ??
        error?.response?.data?.message ??
        error?.message ??
        '请求 Docker 接口失败';
      throw new Error(String(message));
    }
  }

  return {
    settings: () => get<{ available: true; settings: PluginSettings }>('/settings'),
    health: () => get<HealthResp>('/health'),
    overview: () => get<ApiResp<OverviewResp>>('/overview'),
    containers: (stats: boolean) => get<ApiResp<ContainersResp>>('/containers', { stats: stats ? 1 : 0 }),
    container: (id: string) => get<ApiResp<ContainerDetailResp>>(`/containers/${encodeURIComponent(id)}`),
    containerLogs: (id: string, tail: number) =>
      get<ApiResp<ContainerLogsResp>>(`/containers/${encodeURIComponent(id)}/logs`, { tail }),
    images: () => get<ApiResp<ImagesResp>>('/images'),
    image: (id: string) => get<ApiResp<ImageDetailResp>>(`/images/${encodeURIComponent(id)}`),
    networks: () => get<ApiResp<NetworksResp>>('/networks'),
    volumes: () => get<ApiResp<VolumesResp>>('/volumes'),
  };
}

/** 降级响应判定：同时把联合类型收窄成可用数据 */
export function isUnavailable<T>(payload: ApiResp<T>): payload is Unavailable {
  return !!payload && (payload as Unavailable).available === false;
}

export type DockerApi = ReturnType<typeof createDockerApi>;
