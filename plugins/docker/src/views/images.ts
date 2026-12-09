/**
 * 镜像视图：列表（仓库/ID/大小/使用情况）+ 详情抽屉（配置/标签/关联容器）。
 */
import type { PageContext } from '../context';
import { isUnavailable } from '../api';
import type { ImageDetail, ImageSummary } from '../types';
import { createSorter } from '../sorter';

export function createImagesView(page: PageContext): any {
  const { vue, ui, api } = page;
  const { h, ref, computed, watch, onMounted } = vue;
  const EP = page.ui.EP;
  const { ElDrawer, ElInput, ElButton, ElSwitch } = EP;

  return {
    name: 'DockerImagesView',
    setup() {
      const rows = ref<ImageSummary[]>([]);
      const loading = ref(true);
      const error = ref('');
      const query = ref('');
      const onlyDangling = ref(false);
      /** 表头点击排序：大小 / 使用容器 / 创建于（none = 后端默认的仓库名顺序） */
      const sorter = createSorter<'size' | 'containers' | 'created'>(vue);
      const listSize = ui.useTableHeight(); // 实测容器高度，表格恰好填满，避免底部留白

      const drawerOpen = ref(false);
      const activeTab = ref('overview');
      const detail = ref<ImageDetail | null>(null);
      const detailLoading = ref(false);
      const detailError = ref('');

      async function load(silent = false) {
        if (!silent) loading.value = true;
        error.value = '';
        try {
          const payload = await api.images();
          if (isUnavailable(payload)) {
            error.value = payload.error;
            rows.value = [];
            return;
          }
          rows.value = payload.images;
        } catch (e: any) {
          error.value = e?.message || '加载镜像列表失败';
          rows.value = [];
        } finally {
          loading.value = false;
        }
      }

      async function openDetail(row: ImageSummary) {
        drawerOpen.value = true;
        activeTab.value = 'overview';
        detail.value = null;
        detailError.value = '';
        detailLoading.value = true;
        try {
          const payload = await api.image(row.id);
          if (isUnavailable(payload)) {
            detailError.value = payload.error;
            return;
          }
          detail.value = payload.image;
        } catch (e: any) {
          detailError.value = e?.message || '加载镜像详情失败';
        } finally {
          detailLoading.value = false;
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
          if (tab !== 'images') drawerOpen.value = false;
        },
      );
      onMounted(() => void load());

      const filtered = computed(() => {
        const keyword = query.value.trim().toLowerCase();
        const list = rows.value.filter((row) => {
          if (onlyDangling.value && !row.dangling) return false;
          if (!keyword) return true;
          return `${row.name} ${row.shortId} ${row.digest ?? ''}`.toLowerCase().includes(keyword);
        });

        return sorter.apply(list, (row) => {
          if (sorter.key.value === 'size') return row.size;
          if (sorter.key.value === 'containers') return row.containers;
          const created = Date.parse(row.createdAt);
          return Number.isNaN(created) ? null : created;
        });
      });

      const sortHint = computed(() => {
        const key = sorter.key.value;
        if (key === 'none') return '';
        const label = key === 'size' ? '大小' : key === 'containers' ? '使用容器' : '创建于';
        return ` · 按${label}${sorter.order.value === 'asc' ? '升序' : '降序'}`;
      });

      const totalSize = computed(() => rows.value.reduce((sum, row) => sum + row.size, 0));

      function renderTable() {
        // 首次打开页签（还没有任何数据）才展示骨架屏；刷新时保持表格不动
        if (loading.value && rows.value.length === 0) {
          return ui.tableSkeleton({ rows: 9, columns: 5, label: '正在加载镜像列表…' });
        }

        return h('div', { class: 'fmd-table-wrap', ref: listSize.bind }, [
          ui.table({
            data: filtered.value,
            // 同一个镜像可能有多个 tag（ID 相同），行键必须带上仓库:标签
            rowKey: (row: ImageSummary) => `${row.id}::${row.name}`,
            height: listSize.height.value || undefined,
            emptyText: '没有匹配的镜像',
            onRowClick: openDetail,
            columns: [
              {
                label: '仓库 / 标签',
                minWidth: 260,
                render: (row: ImageSummary) =>
                  h('div', null, [
                    h('div', { class: 'fmd-primary' }, [
                      h('span', { class: 'fmd-ellipsis' }, row.repository),
                      h('span', { class: 'fmd-badge' }, row.tag),
                      row.dangling ? ui.tag('悬空', 'warning') : null,
                    ]),
                    row.digest
                      ? h('div', { class: 'fmd-secondary fmd-mono' }, row.digest.replace(/^sha256:/, '').slice(0, 24))
                      : null,
                  ]),
              },
              {
                label: '镜像 ID',
                minWidth: 130,
                render: (row: ImageSummary) => h('span', { class: 'fmd-mono' }, row.shortId),
              },
              {
                label: '大小',
                width: 124,
                header: () =>
                  ui.sortableHeader({
                    label: '大小',
                    active: sorter.isActive('size'),
                    order: sorter.order.value,
                    onClick: () => sorter.toggle('size'),
                  }),
                render: (row: ImageSummary) => h('span', null, row.sizeHuman),
              },
              {
                label: '使用容器',
                width: 126,
                header: () =>
                  ui.sortableHeader({
                    label: '使用容器',
                    active: sorter.isActive('containers'),
                    order: sorter.order.value,
                    onClick: () => sorter.toggle('containers'),
                  }),
                render: (row: ImageSummary) =>
                  row.containers > 0 ? ui.tag(`${row.containers} 个`, 'success') : ui.tag('未使用', 'info'),
              },
              {
                label: '创建于',
                width: 126,
                header: () =>
                  ui.sortableHeader({
                    label: '创建于',
                    active: sorter.isActive('created'),
                    order: sorter.order.value,
                    onClick: () => sorter.toggle('created'),
                  }),
                render: (row: ImageSummary) => ui.relativeShort(row.createdAt),
              },
            ],
          }),
        ]);
      }

      function section(title: string, children: any[]) {
        return h('div', { class: 'fmd-drawer-section' }, [h('h3', null, title), ...children]);
      }

      function renderDrawerBody(image: ImageDetail) {
        return h('div', null, [
          section('基础信息', [
            ui.kvList([
              { label: '镜像名称', value: image.name },
              { label: '镜像 ID', value: h('span', null, [h('span', { class: 'fmd-mono' }, image.id.slice(0, 24)), ui.copyButton(image.id)]) },
              { label: '大小', value: image.sizeHuman },
              { label: '构建层数', value: String(image.layers) },
              { label: '架构 / 系统', value: `${image.architecture || '--'} / ${image.os || '--'}` },
              { label: '创建时间', value: ui.formatDateTime(image.createdAt) },
              { label: '作者', value: image.author || '--' },
              { label: '工作目录', value: image.workingDir || '--', mono: true },
              { label: '运行用户', value: image.user || '--' },
              { label: '入口命令', value: image.entrypoint.join(' ') || '--', mono: true },
              { label: '默认参数', value: image.cmd.join(' ') || '--', mono: true },
            ]),
          ]),
          image.exposedPorts.length > 0
            ? section('暴露端口', [ui.chips(image.exposedPorts)])
            : null,
          image.repoTags.length > 0
            ? section('仓库标签', [ui.chips(image.repoTags, true)])
            : null,
          image.repoDigests.length > 0
            ? section('仓库摘要', [ui.chips(image.repoDigests.map((digest) => digest.replace(/^.*@/, '')), true)])
            : null,
          image.env.length > 0
            ? section('构建环境变量', [h('pre', { class: 'fmd-env' }, image.env.join('\n'))])
            : null,
          Object.keys(image.labels).length > 0
            ? section('标签', [
                h(
                  'div',
                  { class: 'fmd-subtable' },
                  [
                    ui.table({
                      data: Object.entries(image.labels).map(([key, value]) => ({ key, value })),
                      rowKey: 'key',
                      maxHeight: 220,
                      columns: [
                        { label: '键', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-mono' }, row.key) },
                        { label: '值', minWidth: 220, render: (row: any) => h('span', { class: 'fmd-mono' }, row.value || '--') },
                      ],
                    }),
                  ],
                ),
              ])
            : null,
          section(`使用该镜像的容器 (${image.usedBy.length})`, [
            image.usedBy.length === 0
              ? h('div', { class: 'fmd-tip' }, [ui.icon('container', '14px'), h('div', null, '当前没有容器使用该镜像。')])
              : h(
                  'div',
                  { class: 'fmd-subtable' },
                  [
                    ui.table({
                      data: image.usedBy,
                      rowKey: 'id',
                      maxHeight: 240,
                      columns: [
                        { label: '容器', minWidth: 200, render: (row: any) => h('span', { class: 'fmd-primary' }, row.name) },
                        { label: '状态', width: 110, render: (row: any) => ui.stateTag(row.state) },
                        { label: 'ID', width: 130, render: (row: any) => h('span', { class: 'fmd-mono' }, row.shortId) },
                      ],
                    }),
                  ],
                ),
          ]),
        ]);
      }

      function renderDrawer() {
        const image = detail.value;
        return h(
          ElDrawer,
          {
            modelValue: drawerOpen.value,
            'onUpdate:modelValue': (value: boolean) => {
              drawerOpen.value = value;
            },
            size: 'min(720px, 94vw)',
            class: 'fmd-drawer',
            appendToBody: true,
            destroyOnClose: false,
          },
          {
            header: () =>
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, [
                ui.icon('image', '16px'),
                h('span', null, image?.name || '镜像详情'),
                image ? h('span', { class: 'fmd-badge fmd-mono' }, image.shortId) : null,
                image?.dangling ? ui.tag('悬空镜像', 'warning') : null,
              ]),
            default: () => {
              if (detailError.value) {
                return h('div', { class: 'fmd-tip' }, [ui.icon('warning', '14px'), h('div', null, detailError.value)]);
              }
              if (detailLoading.value && !image) return ui.skeleton(6);
              if (!image) return h('div', { class: 'fmd-tip' }, '未选择镜像');
              return renderDrawerBody(image);
            },
          },
        );
      }

      return () => {
        if (error.value) {
          return h('div', { class: 'fmd-pane' }, [
            ui.stateBox({
              iconName: 'warning',
              title: '无法读取镜像列表',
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
              placeholder: '搜索仓库 / 标签 / ID',
              prefixIcon: ui.icon('search'),
            }),
            h('span', { class: 'fmd-auto' }, [
              h(ElSwitch, {
                modelValue: onlyDangling.value,
                'onUpdate:modelValue': (value: string | number | boolean) => {
                  onlyDangling.value = Boolean(value);
                },
                size: 'small',
              }),
              h('span', null, '只看悬空镜像'),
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
                : `${filtered.value.length} / ${rows.value.length} 个镜像 · 合计 ${ui.bytes(totalSize.value)}${sortHint.value}`,
            ),
          ]),
          renderTable(),
          renderDrawer(),
        ]);
      };
    },
  };
}
