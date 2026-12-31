import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import Toolbar from './Toolbar.vue'

const { mockedSetTheme, routerPush } = vi.hoisted(() => ({
  mockedSetTheme: vi.fn(),
  routerPush: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: routerPush }),
}))

vi.mock('@/composables/useTheme', () => ({
  useTheme: () => ({
    themes: [
      { name: 'light', label: '白天', className: '' },
      { name: 'cyber', label: '赛博', className: 'cyber' },
    ],
    activeTheme: { name: 'light', label: '白天', className: '' },
    setTheme: mockedSetTheme,
  }),
}))

function mountToolbar(overrides: Record<string, unknown> = {}) {
  return mount(Toolbar, {
    props: {
      breadcrumbParts: ['projects', 'docs'],
      sortBy: 'name',
      sortOrder: 'asc',
      selectedCount: 0,
      isSingleFileSelected: false,
      selectedHasFolder: false,
      bulkActions: [],
      searchQuery: '',
      matchCount: 0,
      ...overrides,
    },
  })
}

describe('Toolbar.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('渲染面包屑路径', () => {
    const wrapper = mountToolbar()
    expect(wrapper.text()).toContain('projects')
    expect(wrapper.text()).toContain('docs')
  })

  it('点击首页图标触发 navigate(-1)', async () => {
    const wrapper = mountToolbar()
    await wrapper.find('.breadcrumb-home').trigger('click')
    expect(wrapper.emitted('navigate')?.[0]).toEqual([-1])
  })

  it('点击面包屑分段触发 navigate(index)', async () => {
    const wrapper = mountToolbar()
    // 排除首页图标（breadcrumb-home），分段依次对应 index 0、1...
    const links = wrapper
      .findAll('.breadcrumb .el-link')
      .filter((l) => !l.classes().includes('breadcrumb-home'))
    await links[0].trigger('click')
    expect(wrapper.emitted('navigate')?.[0]).toEqual([0])
  })

  it('渲染「新增」下拉触发按钮且菜单含两项', () => {
    const wrapper = mountToolbar()
    const trigger = wrapper.findAll('button').find((b) => b.text().includes('新增'))
    expect(trigger).toBeTruthy()
    // el-dropdown 菜单通过 teleport 渲染到 body
    expect(document.body.textContent).toContain('新增文件')
    expect(document.body.textContent).toContain('新增文件夹')
  })

  it('下拉选择「新增文件夹」触发 create-folder', async () => {
    const wrapper = mountToolbar()
    const dropdown = wrapper.findComponent({ name: 'ElDropdown' })
    dropdown.vm.$emit('command', 'folder')
    await nextTick()
    expect(wrapper.emitted('create-folder')).toHaveLength(1)
  })

  it('下拉选择「新增文件」触发 create-file', async () => {
    const wrapper = mountToolbar()
    const dropdown = wrapper.findComponent({ name: 'ElDropdown' })
    dropdown.vm.$emit('command', 'file')
    await nextTick()
    expect(wrapper.emitted('create-file')).toHaveLength(1)
  })

  it('点击"刷新"触发 refresh', async () => {
    const wrapper = mountToolbar()
    const btn = wrapper.findAll('button').find((b) => b.text().includes('刷新'))
    await btn!.trigger('click')
    expect(wrapper.emitted('refresh')).toHaveLength(1)
  })

  it('无选中时不显示批量操作区', () => {
    const wrapper = mountToolbar()
    expect(wrapper.text()).not.toContain('已选择')
  })

  it('选中 2 项时显示批量操作（删除/移动）', () => {
    const wrapper = mountToolbar({ selectedCount: 2 })
    expect(wrapper.text()).toContain('已选择')
    const text = wrapper.text()
    expect(text).toContain('删除')
    expect(text).toContain('移动')
  })

  it('单选文件时显示"下载"按钮', () => {
    const wrapper = mountToolbar({
      selectedCount: 1,
      isSingleFileSelected: true,
      selectedHasFolder: false,
    })
    expect(wrapper.text()).toContain('下载')
  })

  it('插件注册的批量操作：可见时渲染、点击触发 onClick', async () => {
    const onClick = vi.fn()
    const wrapper = mountToolbar({
      selectedCount: 2,
      selectedHasFolder: true,
      bulkActions: [
        {
          id: 'compress',
          label: '压缩',
          visible: (p: { count: number; hasFolder: boolean }) => p.count > 0 && p.hasFolder,
          onClick,
        },
      ],
    })
    const btn = wrapper.findAll('button').find((b) => b.text().includes('压缩'))
    expect(btn).toBeTruthy()
    await btn!.trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('插件注册的批量操作：可见性不满足时不渲染', () => {
    const wrapper = mountToolbar({
      selectedCount: 0,
      selectedHasFolder: false,
      bulkActions: [
        {
          id: 'compress',
          label: '压缩',
          visible: (p: { count: number }) => p.count > 0,
          onClick: vi.fn(),
        },
      ],
    })
    expect(wrapper.text()).not.toContain('压缩')
  })

  it('主题下拉框渲染已注册主题选项', () => {
    const wrapper = mountToolbar()
    // 工具栏含两个 el-select：排序 + 主题，取第二个（主题）的选项
    const themeSelect = wrapper.findAllComponents({ name: 'ElSelect' })[1]
    const options = themeSelect.findAllComponents({ name: 'ElOption' })
    expect(options).toHaveLength(2)
    expect(options[0].props('label')).toBe('白天')
    expect(options[1].props('label')).toBe('赛博')
  })

  it('切换主题触发 setTheme', () => {
    const wrapper = mountToolbar()
    // 工具栏含两个 el-select：排序 + 主题，取第二个（主题）
    const select = wrapper.findAllComponents({ name: 'ElSelect' })[1]
    select.vm.$emit('update:model-value', 'cyber')
    expect(mockedSetTheme).toHaveBeenCalledWith('cyber')
  })

  it('视图切换控件：默认列表视图，切换网格触发 update:viewMode', async () => {
    const wrapper = mountToolbar()
    const group = wrapper.findComponent({ name: 'ElRadioGroup' })
    expect(group.props('modelValue')).toBe('list')

    group.vm.$emit('update:model-value', 'grid')
    await nextTick()
    expect(wrapper.emitted('update:viewMode')?.[0]).toEqual(['grid'])
  })

  it('视图切换控件：非法值被忽略', async () => {
    const wrapper = mountToolbar()
    const group = wrapper.findComponent({ name: 'ElRadioGroup' })
    group.vm.$emit('update:model-value', 'bogus')
    await nextTick()
    expect(wrapper.emitted('update:viewMode')).toBeUndefined()
  })

  it('布局切换按钮组使用主题令牌，随所有主题自动换肤', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/Toolbar.vue'), 'utf-8')
    const style = source.slice(source.indexOf('<style'))
    const toggleStyles = style.slice(style.indexOf('.view-mode-toggle'))
    // 颜色全部取自主题令牌（--app-*），不写死颜色，白天/赛博/初音等主题切换时自动适配
    expect(toggleStyles).toContain('var(--app-text)')
    expect(toggleStyles).toContain('var(--app-input-bg)')
    expect(toggleStyles).toContain('var(--app-border)')
    expect(toggleStyles).toContain('var(--app-accent)')
    expect(toggleStyles).toContain('var(--app-accent-bg-hover)')
    expect(toggleStyles).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
})

describe('Toolbar.vue 移动端', () => {
  const originalWidth = window.innerWidth

  function setWidth(width: number) {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: width,
    })
  }

  afterEach(() => {
    setWidth(originalWidth)
  })

  function mountMobileToolbar() {
    setWidth(390)
    return mountToolbar()
  }

  function moreDropdown(wrapper: ReturnType<typeof mountToolbar>) {
    const dropdowns = wrapper.findAllComponents({ name: 'ElDropdown' })
    // 第一个是「新增」下拉，最后一个是移动端「更多」下拉
    return dropdowns[dropdowns.length - 1]
  }

  it('移动端渲染「更多」入口，桌面端不渲染', () => {
    expect(mountToolbar().find('.mobile-more').exists()).toBe(false)
    const mobile = mountMobileToolbar()
    expect(mobile.find('.mobile-more').exists()).toBe(true)
  })

  it('移动端通过「更多」菜单切换主题', async () => {
    const wrapper = mountMobileToolbar()
    moreDropdown(wrapper).vm.$emit('command', 'theme:cyber')
    await nextTick()
    expect(mockedSetTheme).toHaveBeenCalledWith('cyber')
  })

  it('移动端通过「更多」菜单跳转页面', async () => {
    const wrapper = mountMobileToolbar()
    moreDropdown(wrapper).vm.$emit('command', 'nav:/config')
    await nextTick()
    expect(routerPush).toHaveBeenCalledWith('/config')
  })

  it('「上一级」按钮：无上级时禁用，有上级时点击触发 go-up', async () => {
    const rootWrapper = mountToolbar()
    const rootBtn = rootWrapper.find('.up-btn')
    expect(rootBtn.exists()).toBe(true)
    expect(rootBtn.attributes('disabled')).toBeDefined()
    await rootBtn.trigger('click')
    expect(rootWrapper.emitted('go-up')).toBeUndefined()

    const wrapper = mountToolbar({ canGoUp: true })
    const btn = wrapper.find('.up-btn')
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')
    expect(wrapper.emitted('go-up')).toHaveLength(1)
  })
})
