import { describe, expect, it } from 'vitest'
import { isAndroidWebView, shouldRequestNativeFullscreen } from './webview'

const ANDROID_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const ANDROID_WEBVIEW_WV_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A.241005.015; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'
const ANDROID_WEBVIEW_CLASSIC_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'
const VIA_UA =
  'Mozilla/5.0 (Linux; Android 15; 24031PN0DC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Via/6.2.0'

describe('webview 环境判定', () => {
  it('Android Chrome 不视为 WebView，可请求原生全屏', () => {
    expect(isAndroidWebView(ANDROID_CHROME_UA)).toBe(false)
    expect(shouldRequestNativeFullscreen(ANDROID_CHROME_UA)).toBe(true)
  })

  it('带 wv 标识的 Android WebView 视为 WebView，跳过原生全屏', () => {
    expect(isAndroidWebView(ANDROID_WEBVIEW_WV_UA)).toBe(true)
    expect(shouldRequestNativeFullscreen(ANDROID_WEBVIEW_WV_UA)).toBe(false)
  })

  it('带 Version/4.0 Chrome/ 的经典 Android WebView UA 视为 WebView', () => {
    expect(isAndroidWebView(ANDROID_WEBVIEW_CLASSIC_UA)).toBe(true)
    expect(shouldRequestNativeFullscreen(ANDROID_WEBVIEW_CLASSIC_UA)).toBe(false)
  })

  it('带 Via 标识的 Android 浏览器视为 WebView', () => {
    expect(isAndroidWebView(VIA_UA)).toBe(true)
    expect(shouldRequestNativeFullscreen(VIA_UA)).toBe(false)
  })

  it('微信 / 腾讯 X5 内核的 Android 内置浏览器视为 WebView', () => {
    const wechat =
      'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A.241005.015; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 XWEB/1310099 MMWEBSDK/20241101 MMWEBID/1234 MicroMessenger/8.0.56.2800(0x28003853) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64'
    const qq =
      'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 MQQBrowser/14.2 Mobile MQQBrowser/14.2.0 TBS/046609'
    expect(isAndroidWebView(wechat)).toBe(true)
    expect(isAndroidWebView(qq)).toBe(true)
    expect(shouldRequestNativeFullscreen(wechat)).toBe(false)
    expect(shouldRequestNativeFullscreen(qq)).toBe(false)
  })

  it('非 Android 平台（桌面 Chrome / iOS Safari）不影响原生全屏', () => {
    const desktop =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    const ios =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    expect(isAndroidWebView(desktop)).toBe(false)
    expect(isAndroidWebView(ios)).toBe(false)
    expect(shouldRequestNativeFullscreen(desktop)).toBe(true)
    expect(shouldRequestNativeFullscreen(ios)).toBe(true)
  })
})
