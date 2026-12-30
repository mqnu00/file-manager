/** HTML 转义（文件名可含 < > & 等字符，v-html 渲染前必须先转义） */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

/**
 * 搜索关键字高亮：返回安全 HTML 字符串，命中片段包一层 `<span class="search-highlight">`。
 * 原文与命中片段都经过 HTML 转义，避免文件名/搜索词注入标签。
 */
export function highlightMatch(text: string, query: string): string {
  if (!query) return escapeHtml(text)
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(escapedQuery, 'gi')
  let result = ''
  let lastIndex = 0
  for (const match of text.matchAll(regex)) {
    const index = match.index ?? 0
    result += escapeHtml(text.slice(lastIndex, index))
    result += `<span class="search-highlight">${escapeHtml(match[0])}</span>`
    lastIndex = index + match[0].length
  }
  result += escapeHtml(text.slice(lastIndex))
  return result
}
