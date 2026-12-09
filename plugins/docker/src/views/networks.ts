/**
 * 网络视图：列表（驱动/范围/子网/连接容器数）+ 详情抽屉（子网、已连接容器、标签与选项）。
 */
import type { PageContext } from '../context';
import { isUnavailable } from '../api';
import type { NetworkInfo } from '../types';

export function createNetworksView(page: PageContext): any {
  const { vue, ui, api } = page;
  const { h, ref, computed, watch, onMounted } = vue;
  const EP = page.ui.EP;
  const { ElDrawer, ElInput, ElSelect, ElOption, ElButton } = EP;

  return {
    name: 'DockerNetworksView',
    setup() {
      const rows = ref<NetworkInfo[]>([]);
      const loading = ref(true);
      const error = ref('');
      const query = ref('');
      const driverFilter = ref('all');
      const listSize = ui.useTableHeight(); // 实测容器高度，表格恰好填满，避免底部留白
      const drawerOpen = ref(false);
      const detail = ref<NetworkInfo | null>(null);

      async function load(silent = false) {
        if (!silent) loading.value = true;
        error.value = '';
        try {
          const payload = await api.networks();
          if (isUnavailable(payload)) {
            error.value = payload.error;
            rows.value = [];
            return;
          }
          rows.value = payload.networks;
          if (detail.value) {
            detail.value = rows.value.find((item) => item.id === detail.value?.id) ?? detail.value;
          }
        } catch (e: any) {
          error.value = e?.message || '加载网络列表失败';
          rows.value = [];
        } finally {
          loading.value = false;
        }
      }

      watch(
        () => page.tick.value,
        () => void load(true),
      );

      // 切到其他页签时收起抽屉（避免抽屉悬浮在别的页签之上）
      watch(
        () => page.activeTab.value,
        (tab: string) => {
          if (tab !== 'networks') drawerOpen.value = false;
        },
      );
      onMounted(() => void load());

      const drivers = computed(() => Array.from(new Set(rows.value.map((row) => row.driver))).sort());

      const filtered = computed(() => {
        const keyword = query.value.trim().toLowerCase();
        return rows.value.filter((row) => {
          if (driverFilter.value !== 'all' && row.driver !== driverFilter.value) return false;
          if (!keyword) return true;
          return `${row.name} ${row.driver} ${row.subnets.map((item) => item.subnet).join(' ')} ${row.shortId}`
            .toLowerCase()
            .includes(keyword);
        });
      });

      function openDetail(row: NetworkInfo) {
        detail.value = row;
        drawerOpen.value = true;
      }

      function renderTable() {
        // 首次打开页签（还没有任何数据）才展示骨架屏；刷新时保持表格不动
        if (loading.value && rows.value.length === 0) {
          return ui.tableSkeleton({ rows: 9, columns: 6, label: '正在加载网络列表…' });
        }

        return h('div', { class: 'fmd-table-wrap', ref: listSize.bind }, [
          ui.table({
            data: filtered.value,
            rowKey: 'id',
            height: listSize.height.value || undefined,
            emptyText: '没有匹配的网络',
            onRowClick: openDetail,
            columns: [
              {
                label: '网络名称',
                minWidth: 220,
                render: (row: NetworkInfo) =>
                  h('div', null, [
                    h('div', { class: 'fmd-primary' }, [
                      h('span', { class: 'fmd-ellipsis' }, row.name),
                      row.composeProject ? h('span', { class: 'fmd-badge' }, `compose: ${row.composeProject}`) : null,
                      row.ingress ? ui.tag('ingress', 'warning') : null,
                      row.internal ? ui.tag('internal', 'info') : null,
                      row.ipv6 ? ui.tag('IPv6', 'info') : null,
                      row.attachable ? ui.tag('attachable', 'info') : null,
                    ]),
                    h('div', { class: 'fmd-secondary fmd-mono' }, row.shortId),
                  ]),
              },
              {
                label: '驱动',
                width: 100,
                render: (row: NetworkInfo) => h('span', null, row.driver),
              },
              {
                label: '范围',
                width: 90,
                render: (row: NetworkInfo) => h('span', null, row.scope),
              },
              {
                label: '子网 / 网关',
                minWidth: 190,
                render: (row: NetworkInfo) =>
                  row.subnets.length === 0
                    ? h('span', { class: 'fmd-dim' }, '--')
                    : h(
                        'div',
                        null,
                        row.subnets.slice(0, 2).map((subnet) =>
                          h('div', { class: 'fmd-secondary fmd-mono' }, `${subnet.subnet}${subnet.gateway ? ` → ${subnet.gateway}` : ''}`),
                        ),
                      ),
              },
              {
                label: '容器',
                width: 90,
                render: (row: NetworkInfo) =>
                  row.containers.length > 0 ? ui.tag(`${row.containers.length} 个`, 'success') : ui.tag('空闲', 'info'),
              },
              {
                label: '创建于',
                width: 110,
                render: (row: NetworkInfo) => ui.relativeShort(row.created),
              },
            ],
          }),
        ]);
      }

      function section(title: string, children: any[]) {
        return h('div', { class: 'fmd-drawer-section' }, [h('h3', null, title), ...children]);
      }

      function renderDrawer() {
        const network = detail.value;
        return h(
          ElDrawer,
          {
            modelValue: drawerOpen.value,
            'onUpdate:modelValue': (value: boolean) => {
              drawerOpen.value = value;
            },
            size: 'min(680px, 94vw)',
            class: 'fmd-drawer',
            appendToBody: true,
            destroyOnClose: false,
          },
          {
            header: () =>
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
                ui.icon('network', '16px'),
                h('span', null, network?.name || '网络详情'),
                network ? ui.tag(network.driver, 'info') : null,
                network ? h('span', { class: 'fmd-badge fmd-mono' }, network.shortId) : null,
              ]),
            default: () => {
              if (!network) return h('div', { class: 'fmd-tip' }, '未选择网络');
              return h('div', null, [
                section('基础信息', [
                  ui.kvList([
                    { label: '网络 ID', value: h('span', null, [h('span', { class: 'fmd-mono' }, network.id.slice(0, 24)), ui.copyButton(network.id)]) },
                    { label: '驱动', value: network.driver },
                    { label: '范围', value: network.scope },
                    { label: '创建时间', value: ui.formatDateTime(network.created) },
                    { label: '内部网络', value: network.internal ? '是' : '否' },
                    { label: 'IPv6', value: network.ipv6 ? '已启用' : '未启用' },
                    { label: '可手动连接', value: network.attachable ? '是' : '否' },
                    { label: '连接容器', value: `${network.containers.length} 个` },
                  ]),
                ]),
                section(`子网 (${network.subnets.length})`, [
                  network.subnets.length === 0
                    ? h('div', { class: 'fmd-tip' }, [ui.icon('network', '14px'), h('div', null, '该网络没有配置 IPAM 子网（如 host / none 网络）。')])
                    : h(
                        'div',
                        { class: 'fmd-subtable' },
                        [
                          ui.table({
                            data: network.subnets,
                            rowKey: 'subnet',
                            maxHeight: 200,
                            columns: [
                              { label: '子网', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-mono' }, row.subnet || '--') },
                              { label: '网关', minWidth: 160, render: (row: any) => h('span', { class: 'fmd-mono' }, row.gateway || '--') },
                            ],
                          }),
                        ],
                      ),
                ]),
                section(`已连接的容器 (${network.containers.length})`, [
                  network.containers.length === 0
                    ? h('div', { class: 'fmd-tip' }, [ui.icon('container', '14px'), h('div', null, '当前没有容器连接到该网络。')])
                    : h(
                        'div',
                        { class: 'fmd-subtable' },
                        [
                          ui.table({
                            data: network.containers,
                            rowKey: 'id',
                            maxHeight: 260,
                            columns: [
                              { label: '容器', minWidth: 180, render: (row: any) => h('span', { class: 'fmd-primary' }, row.name || row.shortId) },
                              { label: 'IPv4', minWidth: 130, render: (row: any) => h('span', { class: 'fmd-mono' }, row.ipv4 || '--') },
                              { label: 'IPv6', minWidth: 130, render: (row: any) => h('span', { class: 'fmd-mono' }, row.ipv6 || '--') },
                              { label: 'MAC', minWidth: 150, render: (row: any) => h('span', { class: 'fmd-mono' }, row.mac || '--') },
                            ],
                          }),
                        ],
                      ),
                ]),
                Object.keys(network.options).length > 0
                  ? section('驱动选项', [
                      h(
                        'div',
                        { class: 'fmd-subtable' },
                        [
                          ui.table({
                            data: Object.entries(network.options).map(([key, value]) => ({ key, value })),
                            rowKey: 'key',
                            maxHeight: 200,
                            columns: [
                              { label: '键', minWidth: 160, render: (row: any) => h('span', { class: 'fmd-mono' }, row.key) },
                              { label: '值', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-mono' }, row.value || '--') },
                            ],
                          }),
                        ],
                      ),
                    ])
                  : null,
                Object.keys(network.labels).length > 0
                  ? section('标签', [
                      h(
                        'div',
                        { class: 'fmd-subtable' },
                        [
                          ui.table({
                            data: Object.entries(network.labels).map(([key, value]) => ({ key, value })),
                            rowKey: 'key',
                            maxHeight: 220,
                            columns: [
                              { label: '键', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-mono' }, row.key) },
                              { label: '值', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-mono' }, row.value || '--') },
                            ],
                          }),
                        ],
                      ),
                    ])
                  : null,
              ]);
            },
          },
        );
      }

      return () => {
        if (error.value) {
          return h('div', { class: 'fmd-pane' }, [
            ui.stateBox({
              iconName: 'warning',
              title: '无法读取网络列表',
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
              placeholder: '搜索网络名称 / 子网 / ID',
              prefixIcon: ui.icon('search'),
            }),
            h(
              ElSelect,
              {
                modelValue: driverFilter.value,
                'onUpdate:modelValue': (value: string) => {
                  driverFilter.value = value;
                },
                size: 'small',
                style: { width: '130px' },
              },
              {
                default: () =>
                  [{ label: '全部驱动', value: 'all' }, ...drivers.value.map((driver) => ({ label: driver, value: driver }))].map(
                    (option) => h(ElOption, { key: option.value, label: option.label, value: option.value }),
                  ),
              },
            ),
            h('div', { class: 'fmd-spacer' }),
            h(
              'span',
              { class: 'fmd-count' },
              loading.value && rows.value.length === 0
                ? '加载中…'
                : `${filtered.value.length} / ${rows.value.length} 个网络`,
            ),
          ]),
          renderTable(),
          renderDrawer(),
        ]);
      };
    },
  };
}
