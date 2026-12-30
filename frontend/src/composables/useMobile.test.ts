import { describe, it, expect, afterEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useMobile, MOBILE_BREAKPOINT } from './useMobile'

const originalWidth = window.innerWidth

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
}

const Host = defineComponent({
  template: '<div class="host">{{ isMobile ? "mobile" : "desktop" }}</div>',
  setup() {
    const { isMobile } = useMobile()
    return { isMobile }
  },
})

afterEach(() => {
  setWidth(originalWidth)
})

describe('useMobile', () => {
  it('初始宽度大于断点时返回 false', () => {
    setWidth(MOBILE_BREAKPOINT + 1)
    const wrapper = mount(Host)
    expect(wrapper.text()).toBe('desktop')
    expect(wrapper.vm.isMobile).toBe(false)
  })

  it('初始宽度小于等于断点时返回 true', () => {
    setWidth(MOBILE_BREAKPOINT)
    const wrapper = mount(Host)
    expect(wrapper.text()).toBe('mobile')
    expect(wrapper.vm.isMobile).toBe(true)
  })

  it('窗口 resize 跨越断点时响应式切换', async () => {
    setWidth(MOBILE_BREAKPOINT + 1)
    const wrapper = mount(Host)
    expect(wrapper.text()).toBe('desktop')
    setWidth(MOBILE_BREAKPOINT - 1)
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.text()).toBe('mobile')
    setWidth(MOBILE_BREAKPOINT + 1)
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.text()).toBe('desktop')
  })

  it('卸载后移除 resize 监听', () => {
    setWidth(MOBILE_BREAKPOINT + 1)
    const wrapper = mount(Host)
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    wrapper.unmount()
    expect(removeSpy).toHaveBeenCalledWith('resize', expect.any(Function))
    removeSpy.mockRestore()
  })
})
