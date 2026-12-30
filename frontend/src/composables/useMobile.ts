import { ref, onMounted, onBeforeUnmount, type Ref } from 'vue'

/**
 * 移动端断点（与各组件/全局样式中的媒体查询保持一致）。
 * 宽度不超过该值时启用触摸/小屏布局。
 */
export const MOBILE_BREAKPOINT = 768

function readIsMobile(breakpoint: number): boolean {
  if (typeof window === 'undefined') return false
  return window.innerWidth <= breakpoint
}

/**
 * 响应式判断当前是否处于移动端视口。
 * 监听 resize（横竖屏切换 / 窗口缩放），组件卸载时自动解绑。
 */
export function useMobile(breakpoint: number = MOBILE_BREAKPOINT): { isMobile: Ref<boolean> } {
  const isMobile = ref(readIsMobile(breakpoint))

  const update = () => {
    isMobile.value = readIsMobile(breakpoint)
  }

  onMounted(() => {
    update()
    window.addEventListener('resize', update)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', update)
  })

  return { isMobile }
}
