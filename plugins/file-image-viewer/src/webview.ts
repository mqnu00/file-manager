/**
 * 运行环境判定（纯函数，便于单测）。
 *
 * Android WebView 及壳浏览器（系统 WebView、Via、微信/QQ 等 X5 内核）中调用原生
 * Fullscreen API 时，宿主应用常按「视频全屏」惯例在 onShowCustomView 里把屏幕强制
 * 横屏；图片全屏不希望被旋转，因此在这些环境里跳过原生全屏，只用页面内覆盖视口的
 * 全屏层（竖屏）。普通 Android Chrome、桌面浏览器与 iOS 浏览器不受影响。
 */

/** 是否为 Android WebView / 壳浏览器（系统 WebView、Via、微信/QQ 等 X5 内核） */
export function isAndroidWebView(userAgent: string): boolean {
  if (!/Android/i.test(userAgent)) return false
  return (
    // 系统 WebView 默认 UA："; wv)"（部分壳浏览器沿用该 UA）
    /\bwv\b/.test(userAgent) ||
    // 系统 WebView 默认 UA："Version/4.0 Chrome/..."（普通 Chrome 无 Version/ 段）
    /\bVersion\/[\d.]+\s+Chrome\//.test(userAgent) ||
    // Via 浏览器
    /\bVia\//i.test(userAgent) ||
    // 微信内置浏览器
    /\bMicroMessenger\//i.test(userAgent) ||
    // QQ / 腾讯 X5 内核（手机 QQ、QQ 浏览器）
    /\bMQQBrowser\//i.test(userAgent) ||
    /\bTBS\//.test(userAgent) ||
    /\bQQ\//.test(userAgent)
  )
}

/** 是否请求浏览器原生全屏：Android WebView 类环境跳过，避免宿主强制横屏 */
export function shouldRequestNativeFullscreen(userAgent: string): boolean {
  return !isAndroidWebView(userAgent)
}
