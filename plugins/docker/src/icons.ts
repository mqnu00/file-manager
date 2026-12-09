/**
 * 内联 SVG 图标。
 *
 * 为什么不用 @element-plus/icons-vue：插件前端是自包含 ESM 包，多引一个包就要多一份
 * 打包体积与版本约束；这里只画 UI 用到的十来个图标，统一 1em 尺寸、currentColor 描边，
 * 自然继承主应用主题色。
 */
type SvgChild = [tag: string, attrs: Record<string, string | number>];

const ICON_SHAPES = {
  // 集装箱 + 水线：元素越少，16px 顶栏下越清晰
  docker: [
    ['rect', { x: 4.4, y: 6.4, width: 7.4, height: 5.4, rx: 1.2 }],
    ['rect', { x: 12.2, y: 6.4, width: 7.4, height: 5.4, rx: 1.2 }],
    ['path', { d: 'M2.8 16.4c2.1 2 4.2 2 6.3 0s4.2-2 6.3 0 4.2 2 6 0' }],
  ],
  container: [
    ['rect', { x: 3.4, y: 7.4, width: 17.2, height: 12.2, rx: 2 }],
    ['path', { d: 'M3.4 11.6h17.2' }],
    ['path', { d: 'M8.4 7.4V5.6a1.2 1.2 0 0 1 1.2-1.2h4.8a1.2 1.2 0 0 1 1.2 1.2v1.8' }],
  ],
  image: [
    ['path', { d: 'M12 3.2 3.2 7.6 12 12l8.8-4.4L12 3.2Z' }],
    ['path', { d: 'M3.2 12 12 16.4 20.8 12' }],
    ['path', { d: 'M3.2 16.4 12 20.8 20.8 16.4' }],
  ],
  network: [
    ['circle', { cx: 12, cy: 5, r: 2.3 }],
    ['circle', { cx: 5, cy: 18.6, r: 2.3 }],
    ['circle', { cx: 19, cy: 18.6, r: 2.3 }],
    ['path', { d: 'M12 7.3v3.2' }],
    ['path', { d: 'M12 10.5 6.6 16.6' }],
    ['path', { d: 'M12 10.5l5.4 6.1' }],
  ],
  volume: [
    ['ellipse', { cx: 12, cy: 6.2, rx: 7.2, ry: 2.9 }],
    ['path', { d: 'M4.8 6.2v11.6c0 1.6 3.2 2.9 7.2 2.9s7.2-1.3 7.2-2.9V6.2' }],
    ['path', { d: 'M4.8 12c0 1.6 3.2 2.9 7.2 2.9s7.2-1.3 7.2-2.9' }],
  ],
  storage: [
    ['rect', { x: 3.2, y: 4.2, width: 17.6, height: 15.6, rx: 2 }],
    ['path', { d: 'M3.2 12.8h17.6' }],
    ['circle', { cx: 16.4, cy: 17.2, r: 0.9 }],
  ],
  refresh: [
    ['path', { d: 'M20.2 12a8.2 8.2 0 1 1-2.4-5.8' }],
    ['path', { d: 'M20.4 3.9v4.6h-4.6' }],
  ],
  search: [
    ['circle', { cx: 10.8, cy: 10.8, r: 6.4 }],
    ['path', { d: 'M15.6 15.6 20.5 20.5' }],
  ],
  back: [['path', { d: 'M15.2 4.8 8 12l7.2 7.2' }]],
  cpu: [
    ['rect', { x: 6.4, y: 6.4, width: 11.2, height: 11.2, rx: 2 }],
    ['rect', { x: 10, y: 10, width: 4, height: 4, rx: 0.8 }],
    [
      'path',
      {
        d: 'M9.2 3.2v3.2M14.8 3.2v3.2M9.2 17.6v3.2M14.8 17.6v3.2M3.2 9.2h3.2M3.2 14.8h3.2M17.6 9.2h3.2M17.6 14.8h3.2',
      },
    ],
  ],
  memory: [
    ['rect', { x: 2.6, y: 7.2, width: 18.8, height: 9.6, rx: 2 }],
    ['path', { d: 'M6.8 7.2v4.2M10.4 7.2v4.2M14 7.2v4.2M17.6 7.2v4.2' }],
    ['path', { d: 'M6.6 19.6h10.8' }],
  ],
  terminal: [
    ['rect', { x: 2.8, y: 4.2, width: 18.4, height: 15.6, rx: 2 }],
    ['path', { d: 'M7 9.8 10 12.8 7 15.8' }],
    ['path', { d: 'M12.6 15.8h4.4' }],
  ],
  tag: [
    ['path', { d: 'M4 4h7.2l8.4 8.4-7.2 7.2L4 11.2V4Z' }],
    ['circle', { cx: 8.2, cy: 8.2, r: 1.2 }],
  ],
  layers: [
    ['path', { d: 'M12 3.4 4 7.6l8 4.2 8-4.2-8-4.2Z' }],
    ['path', { d: 'M4 12.4l8 4.2 8-4.2' }],
  ],
  warning: [
    ['path', { d: 'M12 3.8 21 19.4H3L12 3.8Z' }],
    ['path', { d: 'M12 9.6v4.2' }],
    ['circle', { cx: 12, cy: 16.6, r: 0.6 }],
  ],
  close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
  // 排序指示：未排序时上下箭头（浅色），激活时只亮当前方向
  sort: [
    ['path', { d: 'M8.6 9.6 12 5.6l3.4 4Z', fill: 'currentColor', stroke: 'none' }],
    ['path', { d: 'M8.6 14.4 12 18.4l3.4-4Z', fill: 'currentColor', stroke: 'none' }],
  ],
  caretUp: [['path', { d: 'M7 15 12 8.4 17 15Z', fill: 'currentColor', stroke: 'none' }]],
  caretDown: [['path', { d: 'M7 9 12 15.6 17 9Z', fill: 'currentColor', stroke: 'none' }]],
} satisfies Record<string, SvgChild[]>;

export type IconName = keyof typeof ICON_SHAPES;

export const ICON_NAMES = Object.keys(ICON_SHAPES) as IconName[];

/**
 * 用宿主注入的 Vue 命名空间创建图标组件工厂。
 * 组件实例按名称缓存，多次渲染复用同一个组件定义。
 */
export function createIconFactory(vue: any): (name: IconName) => any {
  const { h, defineComponent } = vue;
  const cache = new Map<string, any>();

  return function icon(name: IconName): any {
    const cached = cache.get(name);
    if (cached) return cached;

    const shapes: readonly SvgChild[] = ICON_SHAPES[name] ?? ICON_SHAPES.docker;
    const component = defineComponent({
      name: `FmdIcon${name.charAt(0).toUpperCase()}${name.slice(1)}`,
      setup() {
        return () =>
          h(
            'svg',
            {
              viewBox: '0 0 24 24',
              width: '1em',
              height: '1em',
              fill: 'none',
              stroke: 'currentColor',
              'stroke-width': 1.6,
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round',
              class: 'fmd-icon',
              'aria-hidden': 'true',
              focusable: 'false',
            },
            shapes.map(([tag, attrs]) => h(tag, { ...attrs })),
          );
      },
    });

    cache.set(name, component);
    return component;
  };
}
