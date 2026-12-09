/**
 * 概览视图：守护进程信息 + 资源统计 + 状态分布 + 存储占用。
 *
 * 纯展示组件：数据由页面容器统一拉取（也算出 Tab 上的计数徽标），
 * 这里只负责渲染与降级状态。
 */
import type { PageContext } from '../context';
import type { OverviewResp } from '../types';

export function createOverviewView(page: PageContext): any {
  const { vue, ui } = page;
  const { h, defineComponent, computed } = vue;

  return defineComponent({
    name: 'DockerOverviewView',
    props: {
      overview: { type: Object, default: null },
      loading: { type: Boolean, default: false },
      error: { type: String, default: '' },
    },
    setup(props: any) {
      const data = computed<OverviewResp | null>(() => props.overview as OverviewResp | null);

      const distribution = computed(() => {
        const counts = data.value?.counts;
        if (!counts) return [] as Array<{ label: string; value: number; color: string }>;
        return [
          { label: '运行中', value: counts.running, color: '#67c23a' },
          { label: '已暂停', value: counts.paused, color: '#e6a23c' },
          { label: '已停止', value: Math.max(0, counts.stopped), color: '#909399' },
        ].filter((item) => item.value > 0 || item.label !== '已暂停');
      });

      const totalForBar = computed(() =>
        distribution.value.reduce((sum, item) => sum + item.value, 0),
      );

      function renderStats(): any {
        const counts = data.value?.counts;
        const info = data.value?.info;
        if (!counts) return null;

        const runningPercent =
          counts.containers > 0 ? Math.round((counts.running / counts.containers) * 1000) / 10 : 0;

        return h('div', { class: 'fmd-stats' }, [
          ui.statCard({
            label: '容器总数',
            value: counts.containers,
            sub: `运行 ${counts.running} · 停止 ${counts.stopped}${counts.paused ? ` · 暂停 ${counts.paused}` : ''}`,
            icon: 'container',
          }),
          ui.statCard({
            label: '运行中',
            value: counts.running,
            sub: `占全部容器 ${runningPercent}%`,
            icon: 'docker',
          }),
          ui.statCard({
            label: '已停止',
            value: counts.stopped,
            sub: counts.paused > 0 ? `另有 ${counts.paused} 个已暂停` : '含异常退出的容器',
            icon: 'warning',
          }),
          ui.statCard({
            label: '镜像',
            value: counts.images,
            sub: info ? `存储驱动 ${info.storageDriver}` : '',
            icon: 'image',
          }),
          ui.statCard({
            label: '网络',
            value: counts.networks,
            sub: `驱动 ${info?.networkPlugins.length ?? 0} 种`,
            icon: 'network',
          }),
          ui.statCard({
            label: '数据卷',
            value: counts.volumes,
            sub: `卷驱动 ${info?.volumePlugins.join(' / ') || '--'}`,
            icon: 'volume',
          }),
        ]);
      }

      function renderDistribution(): any {
        if (!data.value) return null;
        const total = totalForBar.value;
        return ui.card({
          title: '容器状态分布',
          iconName: 'layers',
          hint: `共 ${total} 个容器`,
          children: [
            h(
              'div',
              { class: 'fmd-dist' },
              total === 0
                ? [h('div', { class: 'fmd-dist-seg', style: { width: '100%', background: 'var(--app-border)' } })]
                : distribution.value.map((item) =>
                    h('div', {
                      class: 'fmd-dist-seg',
                      style: { width: `${(item.value / total) * 100}%`, background: item.color },
                      title: `${item.label}：${item.value}`,
                    }),
                  ),
            ),
            h(
              'div',
              { class: 'fmd-legend' },
              distribution.value.map((item) =>
                h('span', null, [
                  h('em', { style: { background: item.color } }),
                  h('span', null, item.label),
                  h('b', null, String(item.value)),
                  h(
                    'span',
                    { class: 'fmd-dim' },
                    total > 0 ? `（${Math.round((item.value / total) * 100)}%）` : '（--）',
                  ),
                ]),
              ),
            ),
          ],
        });
      }

      function renderDisk(): any {
        const disk = data.value?.disk;
        if (!disk) return null;
        return ui.card({
          title: '存储占用',
          iconName: 'storage',
          hint: `合计 ${disk.totalSizeHuman} · 可回收 ${disk.totalReclaimableHuman}`,
          children: disk.items.map((item) =>
            h('div', { class: 'fmd-usage-row' }, [
              h('div', { class: 'fmd-usage-name' }, [
                h('span', null, item.label),
                h('small', null, `${item.active}/${item.count}`),
              ]),
              ui.meter(
                disk.totalSize > 0 ? (item.size / disk.totalSize) * 100 : 0,
                disk.totalSize > 0 ? `${Math.round((item.size / disk.totalSize) * 100)}%` : '0%',
                'var(--app-accent)',
              ),
              h('div', { class: 'fmd-usage-meta' }, [
                h('b', null, item.sizeHuman),
                h('span', null, item.reclaimable > 0 ? `可回收 ${item.reclaimableHuman}` : '无可回收'),
              ]),
            ]),
          ),
        });
      }

      function renderDaemon(): any {
        const info = data.value?.info;
        const version = data.value?.version;
        if (!info || !version) return null;
        return ui.card({
          title: '守护进程',
          iconName: 'terminal',
          hint: `采集耗时 ${data.value?.elapsedMs ?? 0} ms`,
          children: [
            ui.kvList([
              { label: '服务端版本', value: version.version, mono: true },
              { label: 'API 版本', value: version.apiVersion, mono: true },
              { label: '操作系统', value: `${info.operatingSystem} ${info.osVersion}` },
              { label: '架构', value: info.architecture },
              { label: '内核版本', value: info.kernelVersion, mono: true },
              { label: 'CPU / 内存', value: `${info.cpus} 核 / ${info.memTotalHuman}` },
              { label: '存储驱动', value: info.storageDriver, mono: true },
              { label: '日志驱动', value: info.loggingDriver, mono: true },
              { label: 'Cgroup', value: `${info.cgroupDriver} / v${info.cgroupVersion}` },
              { label: '默认运行时', value: info.defaultRuntime || '--', mono: true },
              { label: '数据目录', value: info.dockerRootDir, mono: true },
              {
                label: 'Swarm',
                value:
                  info.swarm.state === 'active'
                    ? `已启用${info.swarm.controlAvailable ? '（管理节点）' : ''}`
                    : '未启用',
              },
            ]),
          ],
        });
      }

      function renderCapabilities(): any {
        const info = data.value?.info;
        if (!info) return null;
        return ui.card({
          title: '驱动与安全',
          iconName: 'tag',
          children: [
            h('div', { style: { marginBottom: '10px' } }, [
              h('div', { class: 'fmd-kv-label', style: { marginBottom: '6px' } }, '网络驱动'),
              ui.chips(info.networkPlugins, true),
            ]),
            h('div', { style: { marginBottom: '10px' } }, [
              h('div', { class: 'fmd-kv-label', style: { marginBottom: '6px' } }, '日志驱动'),
              ui.chips(info.logPlugins, true),
            ]),
            h('div', null, [
              h('div', { class: 'fmd-kv-label', style: { marginBottom: '6px' } }, '安全选项'),
              ui.chips(info.securityOptions, true),
            ]),
            info.warnings.length > 0
              ? h('div', { class: 'fmd-tip', style: { marginTop: '12px' } }, [
                  ui.icon('warning', '13px'),
                  h('div', null, info.warnings.join('；')),
                ])
              : null,
          ],
        });
      }

      function renderUnavailable(): any {
        return ui.stateBox({
          iconName: 'warning',
          title: '无法连接 Docker 守护进程',
          description: props.error || 'Docker 当前不可用。',
          action: h('div', { class: 'fmd-tip', style: { textAlign: 'left', marginTop: '6px' } }, [
            h('div', null, [
              h('div', null, '· 确认 dockerd 正在运行：systemctl status docker'),
              h('div', null, '· 确认运行 File Manager 的用户在 docker 组内（或可访问 /var/run/docker.sock）'),
              h('div', null, '· 自定义 socket 可通过环境变量 DOCKER_HOST 指定'),
            ]),
          ]),
        });
      }

      return () => {
        if (props.error) return h('div', { class: 'fmd-pane' }, [renderUnavailable()]);
        if (props.loading && !data.value) {
          return h('div', { class: 'fmd-pane' }, [ui.skeleton(8)]);
        }
        if (!data.value) {
          return h('div', { class: 'fmd-pane' }, [
            ui.stateBox({ iconName: 'docker', title: '暂无数据', description: '点击右上角刷新重试。' }),
          ]);
        }
        return h('div', { class: 'fmd-pane' }, [
          renderStats(),
          renderDistribution(),
          renderDisk(),
          renderDaemon(),
          renderCapabilities(),
        ]);
      };
    },
  });
}
