/**
 * Docker 管理页外壳：页头（守护进程状态 / 刷新 / 自动刷新 / 返回）+ 分页签。
 *
 * 页面容器负责概览数据与 Tab 计数（概览视图是纯展示），其余视图各自按需拉取；
 * 全页面共用 `tick` 作为刷新信号，自动刷新与手动刷新走同一通道。
 */
import type { PageContext } from './context';
import type { VueApi } from './host-types';
import type { OverviewResp } from './types';
import type { DockerApi, PluginSettings } from './api';
import type { Ui } from './ui';
import { isUnavailable } from './api';
import { createOverviewView } from './views/overview';
import { createContainersView } from './views/containers';
import { createImagesView } from './views/images';
import { createNetworksView } from './views/networks';
import { createVolumesView } from './views/volumes';

export interface PageBase {
  vue: VueApi;
  ui: Ui;
  api: DockerApi;
  settings: PluginSettings;
  pluginData: any;
  navigate: (path: string) => void;
}

export function createDockerPage(base: PageBase): any {
  const { vue, ui, api } = base;
  const { h, defineComponent, ref, computed, onMounted, onUnmounted, watch } = vue;
  const EP = base.ui.EP;
  const { ElTabs, ElTabPane, ElButton, ElSwitch, ElTooltip } = EP;

  return defineComponent({
    name: 'DockerPage',
    setup() {
      const tick = ref(0);
      const activeTab = ref('overview');
      const page: PageContext = {
        vue,
        ui,
        api,
        settings: base.settings,
        tick,
        activeTab,
        navigate: base.navigate,
      };

      const OverviewView = createOverviewView(page);
      const ContainersView = createContainersView(page);
      const ImagesView = createImagesView(page);
      const NetworksView = createNetworksView(page);
      const VolumesView = createVolumesView(page);

      const overview = ref<OverviewResp | null>(null);
      const overviewLoading = ref(true);
      const daemon = ref({
        ok: false,
        label: '正在检测…',
        detail: '',
      });
      const autoRefresh = ref(true);
      const refreshing = ref(false);

      let timer: any = null;

      const counts = computed(() => overview.value?.counts ?? null);

      async function probe() {
        try {
          const payload = await api.health();
          daemon.value = {
            ok: true,
            label: `Docker ${payload.version.version}`,
            detail: `API ${payload.version.apiVersion} · ${payload.version.os}/${payload.version.arch} · 内核 ${payload.version.kernelVersion}`,
          };
        } catch (e: any) {
          const message = e?.message || 'Docker 守护进程不可用';
          daemon.value = { ok: false, label: 'Docker 不可用', detail: message };
        }
      }

      async function loadOverview(silent = false) {
        if (!silent) overviewLoading.value = true;
        try {
          const payload = await api.overview();
          if (isUnavailable(payload)) {
            overview.value = null;
            return;
          }
          overview.value = payload;
        } catch {
          overview.value = null;
        } finally {
          overviewLoading.value = false;
        }
      }

      /**
       * silent=true 为自动刷新：只更新数据，不点亮页头的刷新按钮，
       * 也不让已加载的表格出现任何加载态（避免每 10 秒闪一次）。
       */
      async function refresh(silent = false) {
        if (!silent) refreshing.value = true;
        try {
          tick.value += 1;
          await Promise.all([probe(), loadOverview(silent)]);
        } finally {
          if (!silent) refreshing.value = false;
        }
      }

      function applyAutoRefresh() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        const interval = Number(base.settings?.refreshInterval ?? 10);
        if (!autoRefresh.value || !Number.isFinite(interval) || interval <= 0) return;
        timer = setInterval(() => {
          if (typeof document !== 'undefined' && document.hidden) return;
          void refresh(true);
        }, Math.max(5, interval) * 1000);
      }

      watch(autoRefresh, (value) => {
        applyAutoRefresh();
        void base.pluginData?.set?.('autoRefresh', value)?.catch?.(() => undefined);
      });

      onMounted(async () => {
        // 恢复用户的自动刷新偏好（插件 KV 存储；不可用时保持默认）
        try {
          const saved = await base.pluginData?.get?.('autoRefresh');
          if (typeof saved === 'boolean') autoRefresh.value = saved;
        } catch {
          /* 读取失败不影响页面 */
        }
        applyAutoRefresh();
        await refresh();
      });

      onUnmounted(() => {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      });

      function renderTabLabel(text: string, count: number | null): any {
        return h('span', { class: 'fmd-tab-label' }, [
          h('span', null, text),
          count !== null ? h('span', { class: 'fmd-tab-badge' }, String(count)) : null,
        ]);
      }

      function renderHeader() {
        return h('header', { class: 'fmd-header' }, [
          h('div', { class: 'fmd-heading' }, [
            h(
              ElButton,
              {
                text: true,
                size: 'small',
                title: '返回文件浏览',
                onClick: () => base.navigate('/'),
              },
              { default: () => ui.icon('back', '16px') },
            ),
            h('div', { class: 'fmd-logo' }, ui.icon('docker')),
            h('div', { class: 'fmd-title' }, [
              h('h1', null, 'Docker 管理'),
              h('span', null, '容器 · 镜像 · 网络 · 数据卷（只读）'),
            ]),
          ]),
          h('div', { class: 'fmd-spacer' }),
          h('div', { class: 'fmd-actions' }, [
            h(
              ElTooltip,
              { content: daemon.value.detail || '未获取到守护进程信息', placement: 'bottom' },
              {
                default: () =>
                  h('span', { class: ['fmd-status', daemon.value.ok ? '' : 'is-down'] }, [
                    h('i'),
                    h('span', null, daemon.value.label),
                  ]),
              },
            ),
            h('span', { class: 'fmd-auto' }, [
              h(
                ElSwitch,
                {
                  modelValue: autoRefresh.value,
                  'onUpdate:modelValue': (value: string | number | boolean) => {
                    autoRefresh.value = Boolean(value);
                  },
                  size: 'small',
                },
              ),
              h(
                'span',
                { title: Number(base.settings?.refreshInterval ?? 10) > 0 ? '' : 'config.yml 中 refreshInterval 为 0，自动刷新已禁用' },
                '自动刷新',
              ),
            ]),
            ui.refreshButton(() => void refresh(), refreshing, '刷新'),
          ]),
        ]);
      }

      function renderTabs() {
        const containerCount = counts.value ? counts.value.containers : null;
        const imageCount = counts.value ? counts.value.images : null;
        const networkCount = counts.value ? counts.value.networks : null;
        const volumeCount = counts.value ? counts.value.volumes : null;

        return h(
          ElTabs,
          {
            modelValue: activeTab.value,
            'onUpdate:modelValue': (value: string | number) => {
              activeTab.value = String(value);
            },
            class: 'fmd-tabs',
          },
          {
            default: () => [
              h(
                ElTabPane,
                { name: 'overview', lazy: true, label: '概览' },
                {
                  label: () => renderTabLabel('概览', null),
                  default: () =>
                    h(OverviewView, {
                      overview: overview.value,
                      loading: overviewLoading.value,
                      error: daemon.value.ok ? '' : daemon.value.detail,
                    }),
                },
              ),
              h(
                ElTabPane,
                { name: 'containers', lazy: true, label: '容器' },
                {
                  label: () => renderTabLabel('容器', containerCount),
                  default: () => h(ContainersView),
                },
              ),
              h(
                ElTabPane,
                { name: 'images', lazy: true, label: '镜像' },
                {
                  label: () => renderTabLabel('镜像', imageCount),
                  default: () => h(ImagesView),
                },
              ),
              h(
                ElTabPane,
                { name: 'networks', lazy: true, label: '网络' },
                {
                  label: () => renderTabLabel('网络', networkCount),
                  default: () => h(NetworksView),
                },
              ),
              h(
                ElTabPane,
                { name: 'volumes', lazy: true, label: '数据卷' },
                {
                  label: () => renderTabLabel('数据卷', volumeCount),
                  default: () => h(VolumesView),
                },
              ),
            ],
          },
        );
      }

      return () => h('div', { class: 'fmd-page' }, [renderHeader(), h('div', { class: 'fmd-body' }, [renderTabs()])]);
    },
  });
}
