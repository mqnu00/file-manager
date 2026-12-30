import { describe, it, expect } from 'vitest'
import { escapeHtml, highlightMatch } from './highlight'

describe('highlightMatch', () => {
  it('空查询返回转义后的原文', () => {
    expect(highlightMatch('<a>&', '')).toBe('&lt;a&gt;&amp;')
  })

  it('不区分大小写高亮所有命中片段', () => {
    expect(highlightMatch('Photo-photo.PNG', 'photo')).toBe(
      '<span class="search-highlight">Photo</span>-<span class="search-highlight">photo</span>.PNG'
    )
  })

  it('搜索词中的正则元字符按字面匹配', () => {
    expect(highlightMatch('a+b (1).txt', '(1)')).toBe(
      'a+b <span class="search-highlight">(1)</span>.txt'
    )
    expect(highlightMatch('a.b.txt', 'a.b')).toBe('<span class="search-highlight">a.b</span>.txt')
  })

  it('文件名与搜索词中的 HTML 均被转义', () => {
    const html = highlightMatch('<img src=x onerror=1>', 'onerror')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img src=x <span class="search-highlight">onerror</span>=1&gt;')
    expect(escapeHtml(`"'&<>`)).toBe('&quot;&#39;&amp;&lt;&gt;')
  })
})
