/**
 * 容器视图：列表（名称/镜像/状态/端口/CPU 内存/网络）+ 详情抽屉（概览/挂载/网络/环境变量/标签/日志）。
 * 纯只读：没有任何启停、删除、进入容器的入口。
 */
import type { PageContext } from '../context';
import { isUnavailable } from '../api';
import type { ContainerDetail, ContainerSummary } from '../types';
import { createSorter } from '../sorter';

export function createContainersView(page: PageContext): any {
  const { vue, ui, api } = page;
  const { h, ref, computed, watch, onMounted } = vue;
  const EP = page.ui.EP;
  const { ElDrawer, ElTabs, ElTabPane, ElInput, ElSelect, ElOption, ElSwitch, ElButton, ElAlert, ElMessage } = EP;

  return {
    name: 'DockerContainersView',
    setup() {
      const rows = ref<ContainerSummary[]>([]);
      const loading = ref(true);
      const error = ref('');
      const statsError = ref('');
      const query = ref('');
      const stateFilter = ref('all');
      const statsOn = ref(page.settings.showStats !== false);
      /** 排序：none = 保持 docker ps 顺序（创建时间倒序）；cpu / mem 按实时占用 */
      const sorter = createSorter<'cpu' | 'mem'>(vue, {
        // 没有采集过实时数据时排序没有意义：顺手打开采集并提示
        onBeforeSort: () => {
          if (statsOn.value) return;
          statsOn.value = true;
          void load();
          ElMessage.info('已开启「实时占用」以便按 CPU / 内存 排序');
        },
      });
      const maxHeight = ui.tableHeight();      // 抽屉内小表格的 max-height
      const listSize = ui.useTableHeight();    // 列表表格：实测容器高度，避免底部留白

      const drawerOpen = ref(false);
      /**
       * 抽屉内页签的 name 统一加 `c-` 前缀：因为 Element Plus 用 `pane-${name}`
       * 作为面板 DOM id，若与页面级页签（overview / networks …）同名会产生重复 id。
       */
      const activeTab = ref('c-overview');
      const detail = ref<ContainerDetail | null>(null);
      const detailLoading = ref(false);
      const detailError = ref('');
      const logTail = ref(page.settings.logsTail ?? 200);
      const logs = ref('');
      const logsLoading = ref(false);
      const logsError = ref('');

      let requestSeq = 0;

      async function load(silent = false) {
        const seq = ++requestSeq;
        if (!silent) loading.value = true;
        error.value = '';
        try {
          const payload = await api.containers(statsOn.value);
          if (seq !== requestSeq) return;
          if (isUnavailable(payload)) {
            error.value = payload.error;
            rows.value = [];
            return;
          }
          rows.value = payload.containers;
          statsError.value = payload.statsError ?? '';
          if (drawerOpen.value && detail.value) void loadDetail(detail.value.id, true);
        } catch (e: any) {
          if (seq !== requestSeq) return;
          error.value = e?.message || '加载容器列表失败';
          rows.value = [];
        } finally {
          if (seq === requestSeq) loading.value = false;
        }
      }

      async function loadDetail(id: string, silent = false) {
        if (!silent) detailLoading.value = true;
        detailError.value = '';
        try {
          const payload = await api.container(id);
          if (isUnavailable(payload)) {
            detailError.value = payload.error;
            return;
          }
          detail.value = payload.container;
        } catch (e: any) {
          detailError.value = e?.message || '加载容器详情失败';
        } finally {
          detailLoading.value = false;
        }
      }

      async function loadLogs() {
        if (!detail.value) return;
        logsLoading.value = true;
        logsError.value = '';
        try {
          const payload = await api.containerLogs(detail.value.id, Number(logTail.value));
          if (isUnavailable(payload)) {
            logsError.value = payload.error;
            logs.value = '';
            return;
          }
          logs.value = payload.logs || '（无日志输出）';
        } catch (e: any) {
          logsError.value = e?.message || '读取日志失败';
          logs.value = '';
        } finally {
          logsLoading.value = false;
        }
      }

      function openDetail(row: ContainerSummary) {
        drawerOpen.value = true;
        activeTab.value = 'c-overview';
        detail.value = null;
        logs.value = '';
        logsError.value = '';
        void loadDetail(row.id);
      }

      watch(
        () => page.tick.value,
        () => {
          void load(true);
        },
      );

      // 切到其他页签时收起抽屉（避免抽屉悬浮在别的页签之上）
      watch(
        () => page.activeTab.value,
        (tab: string) => {
          if (tab !== 'containers') drawerOpen.value = false;
        },
      );

      watch(activeTab, (tab) => {
        if (tab === 'c-logs' && detail.value && !logs.value && !logsLoading.value) void loadLogs();
      });

      onMounted(() => {
        void load();
      });

      const filtered = computed(() => {
        const keyword = query.value.trim().toLowerCase();
        const list = rows.value.filter((row) => {
          if (stateFilter.value !== 'all' && row.state !== stateFilter.value) return false;
          if (!keyword) return true;
          const haystack = [
            row.name,
            row.image,
            row.shortId,
            row.status,
            row.composeProject ?? '',
            row.composeService ?? '',
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(keyword);
        });

        // 没有实时数据的容器（未运行 / 未采集）永远排在最后，升降序都成立
        return sorter.apply(list, (row) =>
          sorter.key.value === 'cpu' ? (row.stats?.cpuPercent ?? null) : (row.stats?.memUsage ?? null),
        );
      });

      const sortHint = computed(() => {
        const key = sorter.key.value;
        if (key === 'none') return '';
        const label = key === 'cpu' ? 'CPU' : '内存';
        return ` · 按${label}${sorter.order.value === 'asc' ? '升序' : '降序'}`;
      });

      const runningCount = computed(() => rows.value.filter((row) => row.state === 'running').length);

      function renderPorts(row: ContainerSummary) {
        if (row.ports.length === 0) return h('span', { class: 'fmd-dim' }, '--');
        const shown = row.ports.slice(0, 3);
        const rest = row.ports.length - shown.length;
        return h('div', { class: 'fmd-chips' }, [
          ...shown.map((port) =>
            h(
              'span',
              { class: ['fmd-chip', port.publicPort ? '' : 'is-muted'], title: `${port.type} ${port.privatePort}` },
              port.publicPort ? `${port.publicPort}→${port.privatePort}` : `${port.privatePort}/${port.type}`,
            ),
          ),
          rest > 0 ? h('span', { class: 'fmd-chip is-muted' }, `+${rest}`) : null,
        ]);
      }

      function renderStatsCell(row: ContainerSummary, kind: 'cpu' | 'mem') {
        if (!statsOn.value) return h('span', { class: 'fmd-dim' }, '未采集');
        const stats = row.stats;
        if (!stats) return h('span', { class: 'fmd-dim' }, row.state === 'running' ? '--' : '未运行');
        if (kind === 'cpu') {
          return ui.meter(stats.cpuPercent, `${stats.cpuPercent.toFixed(1)}%`);
        }
        return ui.meter(stats.memPercent, ui.bytes(stats.memUsage));
      }

      function renderTable() {
        // 首次打开页签（还没有任何数据）才展示骨架屏；刷新时保持表格不动
        if (loading.value && rows.value.length === 0) {
          return ui.tableSkeleton({ rows: 9, columns: 8, label: '正在加载容器列表…' });
        }

        return h('div', { class: 'fmd-table-wrap', ref: listSize.bind }, [
          ui.table({
            data: filtered.value,
            rowKey: 'id',
            height: listSize.height.value || undefined,
            emptyText: query.value || stateFilter.value !== 'all' ? '没有匹配的容器' : '当前主机没有容器',
            onRowClick: openDetail,
            columns: [
              {
                label: '名称',
                minWidth: 220,
                render: (row: ContainerSummary) =>
                  h('div', null, [
                    h('div', { class: 'fmd-primary' }, [
                      h('span', { class: 'fmd-ellipsis' }, row.name || row.shortId),
                      row.composeProject
                        ? h(
                            'span',
                            { class: 'fmd-badge' },
                            row.composeService ? `${row.composeProject}/${row.composeService}` : row.composeProject,
                          )
                        : null,
                    ]),
                    h('div', { class: 'fmd-secondary fmd-mono' }, row.shortId),
                  ]),
              },
              {
                label: '镜像',
                minWidth: 200,
                render: (row: ContainerSummary) =>
                  h('div', null, [
                    h('div', { class: 'fmd-primary' }, [h('span', { class: 'fmd-ellipsis' }, row.image)]),
                    h('div', { class: 'fmd-secondary' }, row.command || '--'),
                  ]),
              },
              {
                label: '状态',
                minWidth: 170,
                render: (row: ContainerSummary) =>
                  h('div', null, [
                    h('div', { style: { display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' } }, [
                      ui.stateTag(row.state),
                      ui.healthTag(row.health),
                    ]),
                    h('div', { class: 'fmd-secondary' }, row.status),
                  ]),
              },
              {
                label: '端口',
                minWidth: 150,
                render: (row: ContainerSummary) => renderPorts(row),
              },
              {
                label: 'CPU',
                width: 126,
                header: () =>
                  ui.sortableHeader({
                    label: 'CPU',
                    active: sorter.isActive('cpu'),
                    order: sorter.order.value,
                    onClick: () => sorter.toggle('cpu'),
                  }),
                render: (row: ContainerSummary) => renderStatsCell(row, 'cpu'),
              },
              {
                label: '内存',
                width: 152,
                header: () =>
                  ui.sortableHeader({
                    label: '内存',
                    active: sorter.isActive('mem'),
                    order: sorter.order.value,
                    onClick: () => sorter.toggle('mem'),
                  }),
                render: (row: ContainerSummary) => renderStatsCell(row, 'mem'),
              },
              {
                label: '网络',
                minWidth: 130,
                render: (row: ContainerSummary) =>
                  ui.chips(row.networks.map((network) => network.name), true),
              },
              {
                label: '创建于',
                width: 110,
                render: (row: ContainerSummary) => ui.relativeShort(row.createdAt),
              },
            ],
          }),
        ]);
      }

      function renderDrawerSection(title: string, children: any[]) {
        return h('div', { class: 'fmd-drawer-section' }, [h('h3', null, title), ...children]);
      }

      function renderOverviewTab(container: ContainerDetail) {
        const stats = container.stats;
        return h('div', null, [
          renderDrawerSection('基础信息', [
            ui.kvList([
              { label: '容器 ID', value: h('span', null, [h('span', { class: 'fmd-mono' }, container.id.slice(0, 24)), ui.copyButton(container.id)]) },
              { label: '镜像', value: container.image },
              { label: '命令', value: container.command, mono: true },
              { label: '工作目录', value: container.workingDir, mono: true },
              { label: '运行用户', value: container.user },
              { label: '主机名', value: container.hostname, mono: true },
              { label: '创建时间', value: ui.formatDateTime(container.createdAt) },
              { label: '启动时间', value: ui.formatDateTime(container.startedAt) },
              { label: '退出码', value: container.state === 'running' ? '--' : String(container.exitCode) },
              { label: '重启次数', value: String(container.restartCount) },
              { label: 'PID', value: String(container.pid) },
              { label: '重启策略', value: container.restartPolicy },
              { label: '网络模式', value: container.networkMode },
              { label: '特权模式', value: container.privileged ? '是' : '否' },
              {
                label: '资源限制',
                value:
                  container.limits.cpus || container.limits.memory
                    ? [
                        container.limits.cpus ? `${container.limits.cpus} CPU` : '',
                        container.limits.memory ? `${ui.bytes(container.limits.memory)} 内存` : '',
                        container.limits.pidsLimit ? `${container.limits.pidsLimit} PID` : '',
                      ]
                        .filter(Boolean)
                        .join(' / ')
                    : '未限制',
              },
            ]),
          ]),
          stats
            ? renderDrawerSection('实时资源（单次采样）', [
                h('div', { class: 'fmd-kv' }, [
                  h('div', { class: 'fmd-kv-item' }, [
                    h('div', { class: 'fmd-kv-label' }, 'CPU'),
                    ui.meter(stats.cpuPercent, `${stats.cpuPercent.toFixed(2)}%`),
                  ]),
                  h('div', { class: 'fmd-kv-item' }, [
                    h('div', { class: 'fmd-kv-label' }, `内存（${ui.bytes(stats.memUsage)} / ${ui.bytes(stats.memLimit)}）`),
                    ui.meter(stats.memPercent, `${stats.memPercent.toFixed(1)}%`),
                  ]),
                  h('div', { class: 'fmd-kv-item' }, [
                    h('div', { class: 'fmd-kv-label' }, '网络 I/O'),
                    h('div', { class: 'fmd-kv-value fmd-mono' }, `↓ ${ui.bytes(stats.netRx)} · ↑ ${ui.bytes(stats.netTx)}`),
                  ]),
                  h('div', { class: 'fmd-kv-item' }, [
                    h('div', { class: 'fmd-kv-label' }, '块设备 I/O'),
                    h('div', { class: 'fmd-kv-value fmd-mono' }, `读 ${ui.bytes(stats.blockRead)} · 写 ${ui.bytes(stats.blockWrite)}`),
                  ]),
                  h('div', { class: 'fmd-kv-item' }, [
                    h('div', { class: 'fmd-kv-label' }, '进程数'),
                    h('div', { class: 'fmd-kv-value' }, String(stats.pids)),
                  ]),
                ]),
              ])
            : null,
          container.healthLog.length > 0
            ? renderDrawerSection('健康检查记录', [
                h(
                  'div',
                  { class: 'fmd-subtable' },
                  [
                    ui.table({
                      data: container.healthLog,
                      rowKey: 'start',
                      maxHeight: 200,
                      columns: [
                        { label: '时间', width: 165, render: (row: any) => ui.formatDateTime(row.start) },
                        { label: '结果', width: 70, render: (row: any) => ui.tag(row.exitCode === 0 ? '通过' : `失败(${row.exitCode})`, row.exitCode === 0 ? 'success' : 'danger') },
                        { label: '输出', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-mono' }, row.output || '--') },
                      ],
                    }),
                  ],
                ),
              ])
            : null,
        ]);
      }

      function renderMountsTab(container: ContainerDetail) {
        if (container.mounts.length === 0) {
          return h('div', { class: 'fmd-tip' }, [ui.icon('layers', '14px'), h('div', null, '该容器没有挂载任何卷或目录。')]);
        }
        return h(
          'div',
          { class: 'fmd-subtable' },
          [
            ui.table({
              data: container.mounts,
              rowKey: 'destination',
              maxHeight: maxHeight.value,
              columns: [
                { label: '类型', width: 90, render: (row: any) => ui.tag(row.type, 'info') },
                { label: '名称', minWidth: 140, render: (row: any) => h('span', { class: 'fmd-mono' }, row.name || '--') },
                { label: '来源', minWidth: 220, render: (row: any) => h('span', { class: 'fmd-mono' }, row.source || '--') },
                { label: '容器内路径', minWidth: 180, render: (row: any) => h('span', { class: 'fmd-mono' }, row.destination) },
                { label: '模式', width: 90, render: (row: any) => h('span', { class: 'fmd-mono' }, row.rw ? row.mode : `${row.mode} (只读)`) },
              ],
            }),
          ],
        );
      }

      function renderNetworksTab(container: ContainerDetail) {
        if (container.networks.length === 0) {
          return h('div', { class: 'fmd-tip' }, [ui.icon('network', '14px'), h('div', null, '该容器未接入任何自定义网络（可能使用 host / none 模式）。')]);
        }
        return h(
          'div',
          { class: 'fmd-subtable' },
          [
            ui.table({
              data: container.networks,
              rowKey: 'name',
              maxHeight: maxHeight.value,
              columns: [
                { label: '网络', minWidth: 160, render: (row: any) => h('span', { class: 'fmd-primary' }, row.name) },
                { label: 'IP', minWidth: 140, render: (row: any) => h('span', { class: 'fmd-mono' }, row.ipAddress || '--') },
                { label: '网关', minWidth: 140, render: (row: any) => h('span', { class: 'fmd-mono' }, row.gateway || '--') },
                { label: 'MAC', minWidth: 160, render: (row: any) => h('span', { class: 'fmd-mono' }, row.macAddress || '--') },
              ],
            }),
          ],
        );
      }

      function renderEnvTab(container: ContainerDetail) {
        if (container.env.length === 0) {
          return h('div', { class: 'fmd-tip' }, [ui.icon('terminal', '14px'), h('div', null, '该容器没有设置环境变量。')]);
        }
        return h('div', null, [
          h('div', { class: 'fmd-inline-actions' }, [
            h('span', { class: 'fmd-count' }, `共 ${container.env.length} 条（仅展示，不提供编辑）`),
            h('div', { class: 'fmd-spacer' }),
            ui.copyButton(container.env.join('\n'), '复制全部'),
          ]),
          h('pre', { class: 'fmd-env' }, container.env.join('\n')),
        ]);
      }

      function renderLabelsTab(container: ContainerDetail) {
        const entries = Object.entries(container.labels);
        if (entries.length === 0) {
          return h('div', { class: 'fmd-tip' }, [ui.icon('tag', '14px'), h('div', null, '该容器没有标签。')]);
        }
        return h('div', null, [
          h(
            'div',
            { class: 'fmd-subtable' },
            [
              ui.table({
                data: entries.map(([key, value]) => ({ key, value })),
                rowKey: 'key',
                maxHeight: maxHeight.value,
                columns: [
                  { label: '键', minWidth: 220, render: (row: any) => h('span', { class: 'fmd-mono' }, row.key) },
                  { label: '值', minWidth: 260, render: (row: any) => h('span', { class: 'fmd-mono' }, row.value || '--') },
                ],
              }),
            ],
          ),
        ]);
      }

      function renderLogsTab() {
        return h('div', null, [
          h('div', { class: 'fmd-inline-actions' }, [
            h(
              ElSelect,
              {
                modelValue: logTail.value,
                'onUpdate:modelValue': (value: any) => {
                  logTail.value = Number(value);
                  void loadLogs();
                },
                size: 'small',
                style: { width: '120px' },
              },
              {
                default: () =>
                  [100, 200, 500, 1000].map((value) =>
                    h(ElOption, { key: value, label: `末尾 ${value} 行`, value }),
                  ),
              },
            ),
            h(
              ElButton,
              { size: 'small', loading: logsLoading.value, onClick: () => void loadLogs() },
              { default: () => [ui.icon('refresh', '13px'), h('span', { style: { marginLeft: '5px' } }, '重新读取')] },
            ),
            h('div', { class: 'fmd-spacer' }),
            ui.copyButton(logs.value, '复制日志'),
          ]),
          logsError.value
            ? h(ElAlert, { type: 'error', title: logsError.value, showIcon: true, closable: false, style: { marginBottom: '10px' } })
            : null,
          h('pre', { class: 'fmd-logs' }, logsLoading.value ? '读取中…' : logs.value || '（暂无日志）'),
          h('div', { class: 'fmd-tip', style: { marginTop: '8px' } }, '提示：日志为只读视图，仅拉取容器标准输出/错误输出的末尾若干行。'),
        ]);
      }

      function renderDrawer() {
        const container = detail.value;
        return h(
          ElDrawer,
          {
            modelValue: drawerOpen.value,
            'onUpdate:modelValue': (value: boolean) => {
              drawerOpen.value = value;
            },
            size: 'min(760px, 94vw)',
            class: 'fmd-drawer',
            appendToBody: true,
            destroyOnClose: false,
          },
          {
            header: () =>
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
                ui.icon('container', '16px'),
                h('span', null, container?.name || '容器详情'),
                container ? ui.stateTag(container.state) : null,
                container ? ui.healthTag(container.health) : null,
                container
                  ? h('span', { class: 'fmd-badge fmd-mono' }, container.shortId)
                  : null,
              ]),
            default: () => {
              if (detailError.value) {
                return h('div', { class: 'fmd-tip' }, [ui.icon('warning', '14px'), h('div', null, detailError.value)]);
              }
              if (detailLoading.value && !container) return ui.skeleton(6);
              if (!container) return h('div', { class: 'fmd-tip' }, '未选择容器');

              return h(
                ElTabs,
                {
                  modelValue: activeTab.value,
                  'onUpdate:modelValue': (value: string | number) => {
                    activeTab.value = String(value);
                  },
                },
                {
                  default: () => [
                    h(ElTabPane, { name: 'c-overview', label: '概览' }, { default: () => renderOverviewTab(container) }),
                    h(
                      ElTabPane,
                      { name: 'c-mounts', label: `挂载 (${container.mounts.length})` },
                      { default: () => renderMountsTab(container) },
                    ),
                    h(
                      ElTabPane,
                      { name: 'c-networks', label: `网络 (${container.networks.length})` },
                      { default: () => renderNetworksTab(container) },
                    ),
                    h(
                      ElTabPane,
                      { name: 'c-env', label: `环境变量 (${container.env.length})` },
                      { default: () => renderEnvTab(container) },
                    ),
                    h(
                      ElTabPane,
                      { name: 'c-labels', label: `标签 (${Object.keys(container.labels).length})` },
                      { default: () => renderLabelsTab(container) },
                    ),
                    h(ElTabPane, { name: 'c-logs', label: '日志' }, { default: () => renderLogsTab() }),
                  ],
                },
              );
            },
          },
        );
      }

      return () => {
        if (error.value) {
          return h('div', { class: 'fmd-pane' }, [
            ui.stateBox({
              iconName: 'warning',
              title: '无法读取容器列表',
              description: error.value,
              action: h(ElButton, { size: 'small', onClick: () => void load() }, { default: () => '重试' }),
            }),
          ]);
        }

        return h('div', { class: 'fmd-pane' }, [
          h('div', { class: 'fmd-toolbar' }, [
            h(ElInput, {
              modelValue: query.value,
              'onUpdate:modelValue': (value: string) => {
                query.value = value;
              },
              class: 'fmd-search',
              size: 'small',
              clearable: true,
              placeholder: '搜索名称 / 镜像 / ID / compose',
              prefixIcon: ui.icon('search'),
            }),
            h(
              ElSelect,
              {
                modelValue: stateFilter.value,
                'onUpdate:modelValue': (value: string) => {
                  stateFilter.value = value;
                },
                size: 'small',
                style: { width: '118px' },
              },
              {
                default: () =>
                  [
                    { label: '全部状态', value: 'all' },
                    { label: '运行中', value: 'running' },
                    { label: '已暂停', value: 'paused' },
                    { label: '已退出', value: 'exited' },
                    { label: '已创建', value: 'created' },
                  ].map((option) => h(ElOption, { key: option.value, label: option.label, value: option.value })),
              },
            ),
            h('span', { class: 'fmd-auto' }, [
              h(ElSwitch, {
                modelValue: statsOn.value,
                'onUpdate:modelValue': (value: string | number | boolean) => {
                  statsOn.value = Boolean(value);
                  void load();
                },
                size: 'small',
              }),
              h('span', null, '实时占用'),
            ]),
            h('div', { class: 'fmd-spacer' }),
            sorter.key.value !== 'none'
              ? h(
                  ElButton,
                  { size: 'small', text: true, onClick: () => sorter.clear() },
                  { default: () => [ui.icon('close', '12px'), h('span', { style: { marginLeft: '4px' } }, '清除排序')] },
                )
              : null,
            h(
              'span',
              { class: 'fmd-count' },
              loading.value && rows.value.length === 0
                ? '加载中…'
                : `${filtered.value.length} / ${rows.value.length} 个容器 · 运行中 ${runningCount.value}${sortHint.value}`,
            ),
          ]),
          statsError.value
            ? h(ElAlert, {
                type: 'warning',
                title: `实时资源采集失败：${statsError.value}`,
                showIcon: true,
                closable: false,
                style: { marginBottom: '10px' },
              })
            : null,
          renderTable(),
          renderDrawer(),
        ]);
      };
    },
  };
}
