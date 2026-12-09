/**
 * 数据卷视图：列表（大小/使用容器数/挂载点）+ 详情抽屉（使用该卷的容器、标签）。
 */
import type { PageContext } from '../context';
import { isUnavailable } from '../api';
import type { VolumeInfo } from '../types';

export function createVolumesView(page: PageContext): any {
  const { vue, ui, api } = page;
  const { h, ref, computed, watch, onMounted } = vue;
  const EP = page.ui.EP;
  const { ElDrawer, ElInput, ElButton, ElSwitch } = EP;

  return {
    name: 'DockerVolumesView',
    setup() {
      const rows = ref<VolumeInfo[]>([]);
      const loading = ref(true);
      const error = ref('');
      const query = ref('');
      const hideAnonymous = ref(false);
      const listSize = ui.useTableHeight(); // 实测容器高度，表格恰好填满，避免底部留白
      const drawerOpen = ref(false);
      const detail = ref<VolumeInfo | null>(null);

      async function load(silent = false) {
        if (!silent) loading.value = true;
        error.value = '';
        try {
          const payload = await api.volumes();
          if (isUnavailable(payload)) {
            error.value = payload.error;
            rows.value = [];
            return;
          }
          rows.value = payload.volumes;
          if (detail.value) {
            detail.value = rows.value.find((item) => item.name === detail.value?.name) ?? detail.value;
          }
        } catch (e: any) {
          error.value = e?.message || '加载数据卷失败';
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
          if (tab !== 'volumes') drawerOpen.value = false;
        },
      );
      onMounted(() => void load());

      const filtered = computed(() => {
        const keyword = query.value.trim().toLowerCase();
        return rows.value.filter((row) => {
          if (hideAnonymous.value && row.anonymous) return false;
          if (!keyword) return true;
          return `${row.name} ${row.driver} ${row.mountpoint} ${row.containers.map((item) => item.name).join(' ')}`
            .toLowerCase()
            .includes(keyword);
        });
      });

      const totalSize = computed(() => rows.value.reduce((sum, row) => sum + (row.size ?? 0), 0));
      const usedCount = computed(() => rows.value.filter((row) => row.containers.length > 0).length);

      function openDetail(row: VolumeInfo) {
        detail.value = row;
        drawerOpen.value = true;
      }

      function renderTable() {
        // 首次打开页签（还没有任何数据）才展示骨架屏；刷新时保持表格不动
        if (loading.value && rows.value.length === 0) {
          return ui.tableSkeleton({ rows: 9, columns: 5, label: '正在加载数据卷列表…' });
        }

        return h('div', { class: 'fmd-table-wrap', ref: listSize.bind }, [
          ui.table({
            data: filtered.value,
            rowKey: 'name',
            height: listSize.height.value || undefined,
            emptyText: '没有匹配的数据卷',
            onRowClick: openDetail,
            columns: [
              {
                label: '卷名称',
                minWidth: 220,
                render: (row: VolumeInfo) =>
                  h('div', null, [
                    h('div', { class: 'fmd-primary' }, [
                      h('span', { class: 'fmd-ellipsis fmd-mono' }, row.name),
                      row.anonymous ? ui.tag('匿名', 'info') : null,
                    ]),
                    h('div', { class: 'fmd-secondary' }, row.driver),
                  ]),
              },
              {
                label: '大小',
                width: 110,
                render: (row: VolumeInfo) => h('span', null, row.sizeHuman ?? '未知'),
              },
              {
                label: '使用情况',
                minWidth: 190,
                render: (row: VolumeInfo) =>
                  row.containers.length === 0
                    ? ui.tag('未使用', 'info')
                    : h(
                        'div',
                        { class: 'fmd-chips' },
                        row.containers
                          .slice(0, 2)
                          .map((container) => h('span', { class: 'fmd-chip' }, container.name)),
                      ),
              },
              {
                label: '挂载点',
                minWidth: 260,
                render: (row: VolumeInfo) =>
                  h('span', { class: 'fmd-mono fmd-secondary' }, row.mountpoint || '--'),
              },
              {
                label: '标签',
                minWidth: 120,
                render: (row: VolumeInfo) => {
                  const keys = Object.keys(row.labels).filter((key) => !key.startsWith('com.docker.volume.anonymous'));
                  return keys.length === 0 ? h('span', { class: 'fmd-dim' }, '--') : ui.chips(keys, true);
                },
              },
            ],
          }),
        ]);
      }

      function section(title: string, children: any[]) {
        return h('div', { class: 'fmd-drawer-section' }, [h('h3', null, title), ...children]);
      }

      function renderDrawer() {
        const volume = detail.value;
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
                ui.icon('volume', '16px'),
                h('span', { class: 'fmd-mono', style: { fontSize: '14px' } }, volume?.name || '数据卷详情'),
                volume?.anonymous ? ui.tag('匿名卷', 'info') : null,
              ]),
            default: () => {
              if (!volume) return h('div', { class: 'fmd-tip' }, '未选择数据卷');
              return h('div', null, [
                section('基础信息', [
                  ui.kvList([
                    { label: '名称', value: volume.name, mono: true },
                    { label: '驱动', value: volume.driver },
                    { label: '范围', value: volume.scope },
                    { label: '大小', value: volume.sizeHuman ?? '未知（需要 daemon 支持 system df 统计）' },
                    { label: '链接数', value: String(volume.links) },
                    {
                      label: '挂载点',
                      value: h('span', null, [
                        h('span', { class: 'fmd-mono' }, volume.mountpoint || '--'),
                        ui.copyButton(volume.mountpoint),
                      ]),
                    },
                    { label: '类型', value: volume.anonymous ? '匿名卷（Docker 自动创建）' : '命名卷' },
                  ]),
                ]),
                section(`使用该卷的容器 (${volume.containers.length})`, [
                  volume.containers.length === 0
                    ? h('div', { class: 'fmd-tip' }, [ui.icon('container', '14px'), h('div', null, '当前没有容器使用该数据卷（可能是残留卷，可在确认后手动清理）。')])
                    : h(
                        'div',
                        { class: 'fmd-subtable' },
                        [
                          ui.table({
                            data: volume.containers,
                            rowKey: 'name',
                            maxHeight: 260,
                            columns: [
                              { label: '容器', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-primary' }, row.name) },
                              { label: '容器内路径', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-mono' }, row.destination || '--') },
                              { label: '模式', width: 100, render: (row: any) => h('span', { class: 'fmd-mono' }, row.mode) },
                            ],
                          }),
                        ],
                      ),
                ]),
                Object.keys(volume.labels).length > 0
                  ? section('标签', [
                      h(
                        'div',
                        { class: 'fmd-subtable' },
                        [
                          ui.table({
                            data: Object.entries(volume.labels).map(([key, value]) => ({ key, value })),
                            rowKey: 'key',
                            maxHeight: 200,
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
              title: '无法读取数据卷列表',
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
              placeholder: '搜索卷名称 / 挂载点 / 容器',
              prefixIcon: ui.icon('search'),
            }),
            h('span', { class: 'fmd-auto' }, [
              h(ElSwitch, {
                modelValue: hideAnonymous.value,
                'onUpdate:modelValue': (value: string | number | boolean) => {
                  hideAnonymous.value = Boolean(value);
                },
                size: 'small',
              }),
              h('span', null, '隐藏匿名卷'),
            ]),
            h('div', { class: 'fmd-spacer' }),
            h(
              'span',
              { class: 'fmd-count' },
              loading.value && rows.value.length === 0
                ? '加载中…'
                : `${filtered.value.length} / ${rows.value.length} 个数据卷 · 使用中 ${usedCount.value} · 合计 ${ui.bytes(totalSize.value)}`,
            ),
          ]),
          renderTable(),
          renderDrawer(),
        ]);
      };
    },
  };
}
