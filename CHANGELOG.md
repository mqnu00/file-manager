## v3.0.7 (2026-12-31)

> 文件列表滚动与排序体验：进入目录后列表自动回到顶部；工具栏新增「上一级」按钮，返回上级目录时恢复离开该目录时的滚动位置（列表与网格、桌面与移动端均支持）；文件列表默认改为按名称升序排序。

### ✨ 新增功能

- **工具栏「上一级」按钮**：面包屑左侧新增返回上级目录按钮（根目录禁用，窄屏仅显示图标）；回到上级目录时恢复离开该目录时的列表滚动位置；同目录刷新（重命名/删除等）保持当前滚动位置；从图片查看页或设置页返回主页时也恢复离开时的目录与滚动位置

### 🐛 Bug 修复

- **进入目录后列表未回到顶部**：点击文件夹进入子目录后，列表/网格滚动位置仍停留在上一目录的滚动处。现切换目录时先记录原目录滚动位置，进入子目录后滚动回顶部
- **文件列表默认排序改为按名称升序**：此前默认按类型排序（扩展名），现默认按名称升序（文件夹仍在前），排序方向仍可点击切换

### 🧪 测试

- 调整 `useFileSort` 默认排序用例为「名称升序（文件夹在前）」；新增 `utils/scrollMemory.test.ts`；`HomeView` 补充进入子目录回顶、上一级恢复滚动、面包屑恢复、网格视图滚动、离开主页再返回恢复目录与滚动、同目录刷新保持滚动、快速连续切换目录丢弃过期响应等用例；`Toolbar` 补充「上一级」按钮禁用/触发用例；`FileTable` / `FileGrid` 补充滚动位置读写用例

---

## v3.0.6 (2026-12-30)

> 修复移动端「超大图标」网格视图的触屏交互，并让工具栏「信息列表 / 超大图标」布局切换按钮组跟随各主题配色；缩略图改为完整显示，并新增桌面端悬浮、移动端长按全屏预览原图。

### ✨ 新增功能

- **超大图标全屏原图预览**：桌面端鼠标在缩略图上静止悬浮 2 秒后，以全屏遮罩完整显示图片（暗色背景、`object-fit: contain`）；移动端长按缩略图约 0.5 秒全屏显示，长按前滑动视为滚动取消，长按后不误触发单击打开，也不弹出系统/右键菜单。预览弹出后**点击全屏图片（或遮罩空白处）关闭**（桌面端与移动端一致），Esc 也可关闭；桌面端鼠标移动、移动端松手均不再关闭。全屏图片支持放大缩小：桌面端滚轮、移动端双指捏合，以及底部 − / 百分比复位 / ＋ 按钮，范围 50%–500%，放大后可拖动/单指平移（按位移阈值区分点击与拖动，不误关）；只对图片文件与文件夹（封面图）触发，普通文件与失效符号链接不触发。全屏优先显示已有缩略图，原图加载完成后替换；原图经 `POST /api/files/token` + `GET /api/files/stream` 获取，令牌接口支持文件夹路径（自动解析为封面图）
- **缩略图完整显示（不裁切）**：`GET /api/files/thumbnail` 由居中裁切（cover）改为等比完整缩放（`fit: inside`，小图不放大），前端方格容器内改用 `object-fit: contain`，留白显示主题底色；方形网格与既有尺寸不变。渲染模式版本写入缓存键（`contain-v1`），旧的裁剪缓存自动失效

### 🐛 Bug 修复

- **移动端「超大图标」网格交互失效**：窄屏下网格原先只有桌面端的「单击选中、双击打开、右键菜单」，触屏既无法可靠双击打开、也没有选择/更多菜单入口。现按移动端使用习惯对齐列表卡片：单击 tile 直接打开（文件夹进入目录，文件走 `fileOpen` 打开 handler），左上角复选框负责选择（与工具栏批量操作共用 store 选中态），右上角「更多」按钮复用右键菜单调出底部动作面板；连点/双击不重复触发打开，失效符号链接不可打开且复选框禁用；窄屏网格改为更紧凑的多列布局并扩大触控目标。桌面端保持单击选中（Ctrl/Shift 多选）、双击打开、右键菜单不变

### 🎨 样式优化

- 工具栏「信息列表 / 超大图标」布局切换按钮组改用主题令牌（输入底色、边框、文字、强调色与辉光），白天 / 赛博 / 初音未来及后续插件主题自动跟随换肤，无需逐主题适配

### 🧪 测试

- `FileGrid` 补充移动端网格用例（复选框/更多按钮渲染、单击打开、连点防重复、复选框选择、更多菜单、失效项禁用），以及全屏预览用例（桌面悬浮 2 秒/不足 2 秒离开/鼠标移动不关闭/点击图片与 Esc 关闭/离后再悬浮/原图加载替换与失败回退缩略图、滚轮与按钮缩放/百分比复位/50%–500% 限制/键盘缩放/拖动平移不误关、移动端长按弹出/松手不关闭/点击图片关闭/滑动取消与预览后滑动不关闭/右键屏蔽/长按后点击抑制/双指捏合缩放/单指平移）
- `Toolbar` 补充布局切换按钮组的主题令牌样式回归用例
- 后端：`thumbnailService.test.ts` 改为断言等比完整缩放（比例、不裁切、小图不放大、文件夹封面比例），`files.thumbnail.test.ts` 更新尺寸断言并补充文件夹封面流令牌（成功/无图片 404）用例

---

## v3.0.5 (2026-12-30)

> 文件管理器本体移动端适配与「超大图标」网格视图：移动端下文件列表改为卡片布局、工具栏与批量操作区重排、右键菜单改为底部动作面板、弹窗/表单/日志/插件页适配窄屏与安全区；文件区新增「信息列表 / 超大图标」布局切换，图片与文件夹封面通过新增的缩略图接口按需生成并懒加载。
>
> 涉及主项目前端布局与后端缩略图接口，**插件 API 无变更**，已安装插件无需改动。

### ✨ 新增功能

- **移动端视口识别**：新增 `frontend/src/composables/useMobile.ts`（768px 断点，监听 `resize` 响应横竖屏/窗口变化），页面按窄屏切换移动端布局
- **文件列表移动端卡片布局**：窄屏下不再渲染三列表格，改为卡片行——左侧复选框用于批量选择，中间显示图标、文件名及「大小/修改时间」，右侧「更多」按钮复用右键菜单（重命名/新建文件夹/刷新）；文件夹大小「计算」、搜索高亮、符号链接失效标记与插件打开 handler 均保留；列表刷新后自动清理已失效的选中项
- **工具栏移动端重排**：面包屑单行横向滚动并自动定位到当前目录；操作区仅保留排序/新增/搜索/刷新/更多，窄屏下搜索与刷新收为图标；主题切换、插件页面导航、操作日志、系统配置、插件管理收进「更多」下拉菜单；批量操作栏按钮自动换行
- **右键菜单移动端底部动作面板**：`ContextMenu` 在窄屏下贴底全宽展示，菜单项高度加大并避开底部安全区
- **移动端全局交互细节**：弹窗/消息框/提示宽度贴合视口；按钮、输入框、复选框、树节点、下拉项等触控目标放大（按钮最小 40px）；输入框字号 16px 避免 iOS 聚焦时自动放大；`#app` 使用 `100dvh` 并适配 `env(safe-area-inset-*)`；`index.html` 增加 `viewport-fit=cover`
- **文件区支持「超大图标」布局（内置）**：工具栏新增「信息列表 / 超大图标」切换按钮，选择持久化到 `localStorage`（`file-manager-view-mode`）。超大图标布局为缩略图网格：图片文件直接显示服务端生成的缩略图；文件夹按名称自然排序取第一张图片作为封面缩略图，没有图片时回退为文件夹图标；失效符号链接显示「失效」标记。单击选中（Ctrl/Cmd 切换、Shift 连续区间选择）、双击打开（文件夹进入目录，文件沿用 `fileOpen` 插件打开契约）、右键先选中再弹出菜单；与列表视图共用排序、搜索高亮、批量操作、重命名/删除/移动等全部既有交互。切换布局时清空当前选中。
- **缩略图接口 `GET /api/files/thumbnail`**：服务端用 `sharp` 按需生成 webp 缩略图（正方形 cover、自动旋转、默认 256px、夹在 64–512），磁盘缓存（缓存键含路径/修改时间/大小/尺寸，默认目录 `~/.file-manager/thumbnails/`、环境变量 `FILE_MANAGER_THUMBNAIL_DIR` 可覆盖），并发合并 + 同时转码上限 4，后台清理 30 天过期缓存；文件夹封面取名称自然排序的第一张图片并跳过隐藏文件/子目录；无缩略图时返回 `204`（前端回退图标）；`sharp` 加载失败时降级为 `204`，不阻塞启动。CSP 的 `img-src` 增加 `blob:`（前端以 axios 带鉴权头取回 Blob 后 `createObjectURL` 渲染）。
- 前端抽出共用逻辑：`utils/highlight.ts`（搜索高亮，顺带对文件名做 HTML 转义，修复 `v-html` 注入面）、`utils/fileOpen.ts`（`isFileOpenable` / `openFileWithHandler`，列表与网格共用）、`utils/thumbnail.ts`（缩略图模块级缓存：按 路径+修改时间+大小 失效、并发合并、失败记忆、上限 400 条并回收 object URL）。

### 🎨 样式优化

- 登录页、系统配置页、操作日志页、插件管理页的移动端布局：配置表单标签改为顶部对齐、镜像源输入与按钮纵向排列、吸底操作栏适配安全区；日志筛选栏纵向堆叠、表格横向滚动、分页在窄屏隐藏每页条数选择；插件表格外层增加横向滚动容器、搜索结果卡片纵向排列、安装日志高度收窄
- 路径选择树的节点高度与字号在窄屏增大，移动弹层内的目录列表更易点按

### 🧪 测试

- 新增 `useMobile` 单测（断点初始值、resize 切换、卸载移除监听）
- `FileTable` 补充移动端卡片渲染、勾选、更多菜单、目录大小计算与桌面回退用例
- `Toolbar` 补充移动端「更多」入口、主题切换与页面跳转用例
- `ConfigView`、`LogsView`、`PluginView` 补充移动端表单标签、分页布局与表格滚动容器用例
- 后端：`thumbnailService.test.ts`（扩展名与尺寸归一化、文件夹封面的自然排序/隐藏文件/子目录过滤、生成与磁盘缓存命中、目录封面、空目录/非图片/损坏图片返回 null）、`files.thumbnail.test.ts`（401/400/路径穿越/200 webp 尺寸/文件夹取首图/204 降级）
- 前端：`FileGrid.test.ts`（渲染、缩略图请求与失败回退、单选/Ctrl/Shift 选中、双击打开、右键选中、broken 行、搜索高亮与 HTML 转义、刷新后清理失效选中）、`highlight.test.ts`；`Toolbar.test.ts` 与 `HomeView.test.ts` 补充布局切换/持久化/非法值回退/网格下删除选中用例

### 🔧 工程改进

- 新增仅手动触发的 GitHub Actions 工作流 `.github/workflows/check-npm-token.yml`：调用 npm registry 的 `/-/whoami` 校验仓库 Secret `NPM_TOKEN` 是否有效（已过期/撤销/无效时 workflow 失败），并在 Actions 任务摘要中输出检查结论

---

## v3.0.4 (2026-11-20)

> 修复流式传输的文件句柄泄漏：预览、下载、Office 转换与压缩在客户端中断（返回、拖动进度条、取消）时不再遗留源流，删除文件后磁盘块可立即归还；同步补发 v3.0.3 已记录的 miku 主题吸底修复。
>
> 插件 API 无变更，已安装插件无需改动；本次涉及体验修复的 3 个插件同步发版。

### 🐛 Bug 修复

- **中断预览/下载后删除文件，磁盘空间不归还（文件句柄泄漏）**：`createReadStream().pipe(res)` 在客户端断开时只 `unpipe`、不销毁源流，fd 一直持有 inode（`nlink=0`、显示为 `(deleted)`），块需等进程退出才释放——大视频看一半返回再删除即可复现（实测 512MB 视频一个块都不还）。新增 `backend/src/utils/streamResponse.ts` 统一转发：监听 `res.close` 销毁源流、补 `error` 监听（未发响应头返回 500，已发头直接关闭连接）；接入预览流（Range/非 Range，`routes/fileStream.ts`）、下载流（`services/fileService.ts`）与 Office 转 PDF 产物（`plugins/file-office-viewer`）
- **压缩取消/出错后残留半成品与句柄**：取消或出错时先 `destroy()` 写流再 `unlink`，并移除 abort 监听；archive 的 `error` 事件同样清理半成品（`plugins/compress`）

### 🧪 测试

- 新增 `streamResponse` 单测与路由级集成测试（真实 HTTP 服务 + `/proc/self/fd` 断言 fd 数，非 Linux 自动跳过）；Office 插件补同类用例；compress 插件补「取消后无残留 fd」断言；CI 增加 compress 插件测试步骤

### 🔧 工程改进

- `.gitignore` 忽略 VS Code 本地历史 `.history/`
- README 插件区版本号同步为 v3.0.4

### 📦 插件发版

- `file-manager-plugin-compress` 0.1.0 → **0.1.1**：取消/出错时的半成品与句柄清理
- `file-manager-plugin-file-office-viewer` 0.1.2 → **0.1.3**：转换产物流的中断清理
- `file-manager-plugin-hatsune-miku-theme` 0.1.2 → **0.1.3**：补发 v3.0.3 已记录的「吸底操作栏透底」修复（`panel-replica` 背景对位），该修复此前只进了仓库、未发布到 npm（0.1.2 仍是 2026-08-31 的构建）

---

## v3.0.3 (2026-09-14)

> 设置页体验升级：新增「关于」区块（版本显示、项目地址、检测更新）与布局重构（居中卡片、卡内滚动、吸底操作栏）；「发现插件」搜索结果按包名二次过滤，仅显示名称匹配的条目。
>
> 本版本仅涉及主项目设置页与插件发现搜索的前端体验，**插件 API 无变更**，已发布插件（peer `^3.0.0`）无需重新发布。

### ✨ 新增功能

- **关于与更新检测**：后端新增 `GET /api/system/info`（当前版本 + 项目地址，读取 `backend/package.json`，纯本地无网络请求）与 `GET /api/system/check-update`（查询 npm registry 的 `dist-tags.latest` 并以 semver 比较，启用 npm 镜像源时走同一镜像，10s 超时）；前端配置页新增独立「关于」区块（与「系统配置」同级）：当前版本、GitHub 项目地址、检测更新按钮（发现新版本时提示版本号、Release 链接与 `npm i -g @mqn00/file-manager` 升级命令，仅检测提示、不自动升级）；Demo 模式补充对应 mock 接口
- **插件搜索结果按包名过滤**：「发现插件」对 npm 搜索结果做二次过滤——npm 搜索接口为全文匹配（可能命中描述/关键词而非包名），现仅保留包名包含搜索词的条目（大小写不敏感的包含匹配；`file-manager-plugin-<name>` 短名是全名子串，故同样命中），搜索词为空时不过滤；分页仍以 npm 总命中数为准，过滤后当前页可能少于每页条数

### 🎨 样式优化

- **设置页布局重构**：设置卡片垂直居中（上下 40px 等距），页面级滚动改为卡片内滚动（`config-body` 承担 `overflow-y`），返回栏固定于卡片顶部不随内容滚动，卡片补 `max-width` 防窄屏溢出
- **「关于」独立区块**：移出 `el-form`，升级为与「系统配置」同级的独立区块（复用 `config-header`/`config-title` 视觉），130px 标签列与上方表单标签对齐
- **保存/重置操作栏 sticky 吸底**：操作栏 `position: sticky; bottom: 0`——自然位置在视口下方时钉在滚动区底部、滚到原位即随内容落位，不再悬浮遮挡；补不透明毛玻璃背景与 `z-index` 覆盖滚动经过的内容
- **保存/重置按钮顺序对调**：操作栏从 `el-form-item` 移出为独立按钮条，按钮次序改为「重置」在左、「保存配置」在右，主操作落位到表单常规右侧位置

### 🐛 Bug 修复

- **miku 主题吸底操作栏透底修复**：吸底操作栏在 miku 主题下原为一整块纯色黑、滚动时透出底下表单项；主项目新增主题变量钩子 `--app-panel-replica`（内置主题默认 = `--app-panel`，作为悬浮面板通用契约），miku 主题新增 `panel-replica.ts` 按 body 同套视口几何计算背景图绘制矩形并精确对位（监听 scroll/resize/DOM 挂载/`--miku-bg` 变化，rAF 节流，teardown 完整还原）

### 🧪 测试

- 新增 4 个测试文件（246 行）：`backend/src/routes/system.test.ts`（`/info` 与 `/check-update` 集成测试，含未认证 401、镜像源 URL 断言、registry 非 2xx → 502、网络异常 → 502、超时 → 504）、`frontend/src/api/system.test.ts`、`frontend/src/demo/mockHandlers.test.ts`（系统信息 mock 接口）、`frontend/src/views/ConfigView.test.ts` 新增「关于区块」用例组（版本/项目地址渲染、`getSystemInfo` 失败静默降级、检测更新三种结果分支）

### 📝 文档

- `API.md` 新增「系统信息接口」章节：`GET /api/system/info`、`GET /api/system/check-update`（含响应示例、`502`/`504` 错误说明与镜像源行为）
- `README.md` 特性列表补充「关于与更新检测」

### 🔧 工程改进

- **CI 修复**：移除 backend 依赖中的 `@mqn00/file-manager-plugin-file-viewer`（其 peer `@mqn00/file-manager@^3.0.0` 无法从 lock 文件解析导致 `npm ci` 失败）；该提交位于 v3.0.2 发布提交之后、未收录进 v3.0.2 段落，随本版本一并发布
- **接入 Codecov 覆盖率上传**：CI 的后端/前端单测步骤改为 `vitest run --coverage`（两处 `vitest.config.ts` 本就配置了 `lcov` reporter），新增两步 `codecov/codecov-action@v5` 以 `flags: backend` / `frontend` 分别上传各自 `coverage/lcov.info`（`disable_search` 限定只上传指定文件，`fail_ci_if_error: false` 令 fork PR 取不到 token 时仅告警不阻断）；上传置于单测之后、E2E 之前，E2E 失败不会丢掉已产出的覆盖率报告
- **新增根 `codecov.yml`**：打开 PR 上的「项目覆盖检查」（`coverage.status.project`——Codecov 默认只挂 git diff 的 patch 检查）与 PR 评论中的「项目覆盖报告」（`comment.hide_project_coverage: false`——默认只显示 diff 覆盖）；两项均以 `informational: true` **非阻塞**起步（检查照常显示但不拦合并，待基线稳定后去掉该行即转为阻塞）；`flags` 声明 `carryforward: true`，避免某一侧单测未上传时其覆盖率被误判为 0 而出现假暴跌；配置已通过 `https://codecov.io/validate` 校验

---

## v3.0.2 (2026-09-04)

> 配置增强：新增 npm 镜像源配置与连通性测试功能。
>
> 本版本仅涉及主项目配置功能，**插件 API 无变更**，已发布插件无需重新发布。

### ✨ 新增功能

- **npm 镜像源配置与连通性测试**：`config.yml` 新增 `npmRegistry` 配置段（url / enabled），默认 npmmirror 但不启用；后端新增 `POST /api/config/test-registry` 接口，请求测试延迟（10s 超时）；`PUT /api/config` 支持 `npmRegistry` 字段热更新；插件安装/卸载/回滚自动注入 `--registry`（enabled 时）；前端配置页新增「npm 镜像源」表单：URL 输入 + 启用开关 + 测试连通按钮

---

## v3.0.1 (2026-09-02)

> 插件安装稳定性修复：定位并修复生产环境"第二个插件安装失败"问题（`ENOTEMPTY: directory not empty, rmdir lodash/fp` 与重装报 "installed but not found"）。
>
> 本版本仅涉及主项目安装/任务机制，**插件 API 无变更**，已发布插件（peer `^3.0.0`）无需重新发布。

### 🐛 Bug 修复

- **插件安装失败根因修复**：安装插件时 npm 7+ 会自动把宿主 peer（`@mqn00/file-manager`，约 180 个包）装进插件 store，导致安装慢、易被应用超时中途杀死，留下损坏的隐藏锁文件（`node_modules/.package-lock.json`）与撕裂的包目录；此后每次安装 npm 都会判定全树不可信，退役全部已装包并重建，重建期间解包大包（lodash 1050 文件）时 `rmdir lodash/fp` 撞上非空目录 → `ENOTEMPTY (-39)`；残缺目录又使重装出现 "up to date" 假成功 → 报 "installed but not found"
- **安装默认不再自动安装宿主 peer**：`npm install` 默认追加 `--legacy-peer-deps`（宿主 API 由运行时经 `ctx` 注入，无需装入 store；实测 file-code-viewer 由 181 包/2 分钟降至 2 包/2 秒）；"强制安装"改为追加 `--force`
- **移除安装自动超时**：不再有 120 秒硬超时杀进程（中断正是锁文件损坏的源头），安装进程持续到结束，进度可观察、可手动终止
- **npm 操作互斥**：安装/版本切换/回滚卸载/删除卸载共用串行队列（同一 store 永远只有一个 npm 进程），杜绝并发 reify 互相撕扯
- **撕裂目录自愈**：npm 退出 0 但插件不可解析时，定位残缺包目录（含 `@scope`）删除并在锁内重装一次

### ✨ 新增功能

- **插件安装进度面板**：安装时弹出 modal，实时显示 npm 增量日志（1s 轮询）、状态（正在安装/完成/失败/已手动终止）与退出码；安装完成前 modal 不可关闭（无右上角 X、ESC/遮罩失效），成功后面板停留"安装完成"，由用户点击"关闭"触发页面刷新；支持**手动终止**（SIGTERM，残留目录由下次安装自愈）
- **安装任务 API**：`GET /api/plugins/install-tasks`（任务列表，页面刷新后恢复面板）、`GET /api/plugins/install-log/:id?offset=N`（增量日志，结束保留 10 分钟）、`POST /api/plugins/install-log/:id/terminate`（手动终止）；安装请求不再受前端 10 秒 axios 超时约束（`timeout: 0`），支持预生成 `taskId` 即时轮询

---

## v3.0.0 (2026-08-31)

> v3.0.0 正式发布。以下为自 v3.0.0-beta7 以来的变更汇总（beta7 及更早版本记录见下）。

### ✨ 新增功能

- **文件/目录名称搜索**：工具栏新增搜索框，支持实时过滤当前目录下的文件和文件夹，显示匹配数量统计（基于前端 composable `useFileSearch`，大小写不敏感）
- **插件数据目录**：主项目为插件提供按短名隔离、跨重启保留的本地持久化存储
  - 后端：`ctx.dataDir`（私有目录绝对路径，可直写缓存/二进制大文件）+ `ctx.storage`（结构化 KV，`get`/`set`/`delete`/`has`/`keys`/`all`，JSON 序列化落盘 `<dataDir>/store.json`）
  - 前端：`ctx.pluginData`（KV 接口与后端一致，`get`/`set`/`remove`/`all`），正式环境经已认证 HTTP 调用后端 `ctx.storage`，Demo 模式降级 localStorage 垫片
  - HTTP 端点：`GET/PUT/DELETE /api/plugins/:name/data[/:key]`（均需认证；`:name` 仅限已配置的插件，防止越目录建目录）；`DELETE /api/plugins/:name?clearData=1` 删除插件时一并清除数据目录
  - 生命周期：首次访问惰性创建，卸载/重启保留，仅显式勾选「同时删除本地数据目录」时清除；键禁止路径分隔符、值须可 JSON 序列化
- **sudo 提权**：浏览目录（目录不可读）、读取文件内容、新建文件/文件夹、重命名、删除（单文件/批量）、写入文件内容因权限不足（`EACCES`/`EPERM`）失败时，前端弹出提权对话框收集 ubuntu 用户名 + 密码，后端校验后限时缓存凭据并自动以 `sudo` 重试原操作
  - 列目录提权基于 `sudo find -printf` 实现；仅个别条目不可访问（如受限符号链接）时以 `lstat` 信息降级展示，不再导致整页 500
  - 读文件提权基于 `sudo dd` 按 4KB 块对齐读取后裁剪目标区间，避免整文件载入
  - 凭据内存级限时缓存，有效期由 `config.yml` 的 `auth.elevationTtlMinutes` 控制（默认 5 分钟，可配 5/10 等，热加载生效）；过期 / 后端进程重启 / 前端登出即失效
  - 总开关 `features.sudoElevation`（默认 `true`），关闭后不进入提权流程
  - 新增接口 `POST /api/auth/elevate`、`POST /api/auth/elevate-clear`；权限不足错误统一为 `403` + `code: ELEVATION_REQUIRED`
  - 提权创建/重命名的文件默认归还属主给应用启动用户（对话框「提权后归还属主」勾选项，默认勾选），避免文件变 root 属主后应用无法再读写
  - 安全：sudo 以数组参数调用（不进 shell，路径加 `--` 防注入），密码仅存内存不落盘
- **插件工具栏操作挂载点**：主应用新增批量操作注册表（`window.__fm_bulk_actions` + `useBulkActions`），
  前端插件可注册显示在文件浏览器批量操作栏的自定义操作按钮（可见性 + 点击回调，按 id 幂等覆盖），
  为“压缩”等由插件提供能力的场景提供平台扩展点
- **插件外部任务接入后台任务系统**：主应用任务系统支持插件驱动的后台任务——新增
  `createExternalTask`（建任务条目 + 冲突检测 + 取消信号，不自动执行）、`updateTaskProgress`（进度上报）、
  `finalizeTask`（终态收尾 + 广播 + 移除）并暴露到插件 `ctx.services.task`；任务类型/阶段恢复
  `compress`，压缩任务可取消；TaskPanel 恢复压缩任务卡片（进度/速度/当前文件/取消）
- **插件页面导航挂载点**：主应用新增页面导航注册表（`window.__fm_nav_actions` + `useNavActions`），
  前端插件可注册顶栏图标按钮跳转插件页面路由（`{ id, label, path, icon }`，按 id 幂等覆盖），
  为“系统信息”等由插件提供页面的场景提供平台扩展点
- **前端插件卸载/重载生命周期（teardown 契约）**：前端插件补齐"加载 → 卸载 → 重载"完整生命周期，
  卸载/重载插件不再需要刷新页面——
  - `install(ctx)` 返回值可扩展为 teardown 函数（撤销 install 期间的全局副作用：移除监听器、
    注销注册表条目、移除样式、关闭自挂载对话框）；`FrontendPluginInstallFunction` 类型同步放宽
  - 平台自动收集并清理两类资源：`ctx.router.addRoute` 注册的路由（卸载时逐个移除）、
    `ctx.composables.useTheme().registerTheme` 注册的主题（卸载时逐个 `unregisterTheme`，
    若为当前活动主题则回退默认并持久化）
  - 清理顺序「路由 → 主题 → 插件 teardown」，任一步骤失败仅记日志不阻断；同一插件重复加载
    自动先卸载旧实例（重载 = 先清理再 install）
  - `useTheme` 新增 `unregisterTheme(name)`；`window.__fm_bulk_actions` / `window.__fm_nav_actions`
    注册表新增 `unregister(id)`（插件 teardown 用于移除自己注册的按钮/入口）
  - 插件管理页「卸载」「重载」按钮接入前端清理流程，成功提示不再要求刷新页面
- **文件打开契约（平台化）**：新增前端平台挂载点 `ctx.platform.fileOpen`（`window.__fm_file_open`），
  插件注册 `{ id, canOpen(file), open(file) }` 声明"能打开哪些文件"——
  - 主应用渲染文件列表时逐行调用 `canOpen` 判定并打 `is-openable` 标记（数据驱动，注册表变化自动重算），
    单击文件名按注册序分发首个命中 handler 的 `open()`，无命中维持默认行为；文件夹进入目录行为不变
  - 插件不再劫持 document 点击事件、不再扫描主应用 DOM；viewer 类插件通过该契约声明打开能力
  - 平台自动收集该注册表 handler 的注销函数，卸载/重载时与路由、主题一并清理（插件仍可自行 teardown 注销，幂等）
- **`ctx.router` 新增编程式导航**：`push(to)` / `replace(to)`（vue-router 原生处理 history / hash 双模式），
  替代插件自造的 `history.pushState + PopStateEvent` hack；"上一张/下一张"等原地切换场景用 `replace` 避免历史栈膨胀
- **插件兼容性校验（宿主版本 + 插件依赖版本，硬阻塞 / 软提示分级）**：主项目在**安装 / 运行时加载 / 启动自动加载**三处对插件做双轴校验——
  - 宿主版本轴：校验 `fileManagerPlugin.minHostVersion`（缺省回退 `peerDependencies["@mqn00/file-manager"]`，
    `file:`/`link:` 路径型 peer 视为无约束）；当前主项目为预发布版时以 `includePrerelease` 规则判定避免误判
  - 依赖版本轴：校验 `fileManagerPlugin.dependencies`（含 `dependsOn` 名称）满足"已安装 + 已启用 + 已启动 + 版本满足 semver range"，
    区分 `missing` / `disabled` / `not-started` / `mismatch` 四种状态
  - **硬阻塞（不允许加载）**：任一依赖 `missing`/`disabled`/`not-started`，**或**宿主不兼容且存在依赖 `mismatch`（多方面不兼容）；
    安装场景还会 `npm uninstall` 回滚并清配置
  - **软提示（仍允许加载，仅告警）**：仅宿主版本偏低，或仅依赖 `mismatch`（依赖已装/已启用/已启动但版本偏低）；
    `GET /api/plugins`、`/load`、`/install` 返回 `compatibilityWarning` 字段，前端弹警告
  - `GET /api/plugins` 额外返回 `minHostVersion` / `dependencyIssues` / `compatible` / `compatibilityWarning`；
    插件管理页硬阻塞显示红色「不兼容」标签（禁用加载），软提示显示黄色「兼容警告」标签

### 🔧 变更

- **插件类型系统完善**：Window 全局扩展类型化，消除 `window as unknown` 强转；发布批量操作/导航注册表类型，消除插件本地类型副本
- **插件加载竞态修复**：同批插件加载改为串行，修复并行 install 层归属竞态误删其他插件路由
- **插件事件统一**：`PLUGINS_CHANGED_EVENT` 统一由主项目平台层定义，插件经 `ctx` 读取
- **file-viewer 系插件迁移到平台契约**：file-viewer 核心删除 document 捕获阶段点击劫持、`document.body`
  MutationObserver 扫描与 `.has-viewer` 事后打标，改为注册文件打开 handler（`canOpen`/`open`）并由主应用
  渲染期打 `is-openable` 标记；file-viewer（查看/返回/配置页）、file-image-viewer（上一张/下一张，改 `replace`）、
  system-info（返回主页）移除全部 pushState hack，改用 `ctx.router.push/replace`

- **压缩功能提取为独立插件**：主应用删除内置压缩（工具栏压缩按钮、`POST /api/tasks/compress` 任务型压缩、
  `POST /api/files/zip` SSE 压缩及 `/zip/cancel`），压缩改由插件 `@mqn00/file-manager-plugin-compress`
  提供（详见插件 README 与 API.md）
- **压缩任务改为后台任务**：插件 `POST /api/plugin/compress/zip` 由 SSE 流改为创建后台任务并返回
  `taskId`（进度/取消/完成走任务系统，TaskPanel 展示），取消/断开不再终止执行，任务可跨页面跟踪
- **系统信息抽取为独立插件**：主应用删除内置系统信息（`GET /api/system`、SystemInfoView、
  `/system` 路由、前端 system API 与 demo mock、`systeminformation` 依赖），改由插件
  `@mqn00/file-manager-plugin-system-info` 提供（页面 `/plugin/system-info` + 顶栏导航入口 +
  `GET /api/plugin/system-info/info`，详见插件 README 与 API.md）
- 内置插件适配 teardown 契约：file-viewer 核心删除自造 `INSTALL_KEY` 全局清理标记改为返回 teardown；
  7 个 file-\* 查看器卸载时注销查看器模块并移除注入样式；compress 卸载时移除批量操作、关闭打开的
  对话框并移除样式；system-info 卸载时移除顶栏入口；smb/hatsune-miku-theme 卸载时移除注入样式
  （miku 同时断开 tooltip 背景观察器）
- 主项目 `frontend/src/pluginLoader.ts` 重写为实例化加载器：`loadPluginFrontend`（幂等）、
  `unloadPluginFrontend`、包装 ctx（Proxy 拦截 addRoute/registerTheme 做平台收集）
- **查看器服务化架构**：file-viewer 核心删除 `__fm_file_viewer_registry__` 全局注册表，改为经
  `registerService('file-viewer:viewers')` 暴露注册服务；子查看插件（file-image/video/code/office/binary/music/markdown）经后端 `ctx.getService('file-viewer:viewers').registerViewer(meta)` 向核心报备能力（默认扩展名 + 查看页路由），核心持有解析权（配置表可改写扩展名归属）；各子插件改为注册自有查看页路由（`/plugin/<id>/view`）而非注入组件到全局注册表
- **file-viewer 分离文件标记判定与打开能力**：将文件标记判定（`canOpen`）与实际打开逻辑（`open`）分离，提升可维护性
- **服务停止级联卸载依赖插件**：`unloadPlugin` 停止托管服务时递归检查 `dependsOn` 包含该服务的其他托管服务，自动卸载其所属插件（对称于启动方向的 `startOneService` 等待机制）；file-viewer 的 `viewers` 服务停止时自动级联停/卸 7 个子查看插件
- **前端单测超时抖动治理**：`frontend/vitest.config.ts` 显式设置 `testTimeout: 10s`（原为 vitest 默认 5s）并将 fork worker 并发上限设为 8（16 核机器默认 15）。背景：CPU 过载（负载 ≥ 核数）时多个 worker 并发冷启动（全量 import element-plus + 编译 SFC），文件内首个/全部重度 mount 用例偶发 `Test timed out in 5000ms`；用例单跑 <2s，属调度饿死而非逻辑缺陷。修复后在 14 个占核进程负载下连跑两轮 272/272 全过（对照：同负载旧配置复现 3 例超时失败；`maxWorkers=4` 亦可全过但套件耗时翻倍）

---

## v3.0.0-beta7 (2026-08-20)

### ✨ 新增功能

- 插件页面路由支持 `meta.requiresAuth` 自声明登录拦截：插件通过 `ctx.router.addRoute` 声明 `requiresAuth: true` 时，未登录访问该页面会被路由守卫重定向到登录页（登录后跳回原页面）；纯主题/公开页面不声明即默认放行
  - 类型定义同步：backend 插件类型（`backend/src/plugin/frontend-types.ts`）与前端 context（`frontend/src/context.ts`）新增 `PluginRouteRecord`，提供 `meta.requiresAuth` 类型提示与文档
  - hatsune-miku 主题插件页面落地声明（其自定义背景上传/删除接口已挂认证，页面随之需要登录）
  - 配套测试：路由守卫新增插件路由 requiresAuth 拦截/放行用例
- 引入 file-viewer 查看插件体系（图片/代码/视频/音频/二进制/Office/Markdown 子插件），主应用零改动即可扩展文件查看能力
- 新增 file-image-viewer 图片查看器：缩放 / 旋转 / 适应窗口 / 拖拽 / 滚轮缩放（以鼠标位置为锚点），工具栏展示分辨率、DPI、位深度（PNG/JPEG/GIF/BMP/WebP 解析文件头）
- 新增 file-markdown-viewer：Markdown 只读预览（marked + highlight.js 语法高亮）
- 配置页支持用户指定默认查看器（替代硬编码兜底）
- 查看器支持自由选择全部已注册模块，并增加媒体加载错误提示
- 插件需声明 `frontendPage` 才显示进入前端入口按钮
- 文件列表所有文件悬浮可点击样式，已注册查看器的文件常驻高亮
- 主页目录路径记忆改用 sessionStorage 临时记忆
- 工具栏「新建」按钮改造为下拉菜单，新增创建文件功能（命名空文件）

### 🐛 Bug 修复

- 修复查看文件返回后 has-viewer 样式丢失
- 修复直接刷新查看器 URL 时文件大小显示为 0B（store 为空时异步补全真实元数据）
- 修复十六进制查看器跳转偏移输入框无法输入（ElInput 的 `onUpdate` 应为 `onUpdate:modelValue`），新增回车跳转与格式占位符提示
- 修复提权失败不应清除文件管理器自身的登录令牌（凭据缓存与会话令牌分离）
- 修复符号链接指向目录时 `isDirectory` 误报为 `false`（后端 `fileService` stat 判断逻辑）
- 修复 file-viewer 首次加载查看器状态拉取失败的兜底重试
- 修复 file-viewer `canOpenExt` 未考虑 `defaultViewer` 导致无专属映射的文件不可点击
- 修复 file-viewer 主页空白——插件不可从 external 包导入运行时常量
- 修复子查看插件卸载时从 file-viewer 注册表注销查看器
- 修复批量操作注册表在入口提前就绪，修复 dev 模式下插件压缩按钮静默注册失败
- 修复压缩根目录压缩时默认输出目录归一化为 `/`，修复误报缺少输出文件夹
- 修复图库缩略图溢出遮住高亮边框

### 🎨 样式与规范

- 插件样式与主题适配规范：颜色只用 `--app-*` 主题令牌（带 fallback）、禁硬编码；暗色主题声明 `color-scheme: dark`；注入类名必须带插件前缀；Monaco/PDF 等第三方组件内部主题订阅 `useTheme()` 联动
- file-viewer 系插件类名前缀化与令牌化整改（`fiv-`/`fcv-`/`fbv-`/`fvv-` 等）
- 卸载/重载插件期间阻止页面其他操作（整卡遮罩 + 按钮禁用）

### 🔧 工程改进

- 文件 I/O 上收主项目平台：file-viewer 新增查看器映射配置主页，5 个文件查看器插件 I/O 迁移至 `ctx.api.fileIO`
- `fileIO` 降为纯二进制透传，文本/二进制/大小判断下沉到消费方插件
- 修复插件热重载临时副本保留 node_modules 依赖解析链
- 十六进制查看器虚拟滚动改造，解决大文件加载性能问题（渲染节点从约 52 万降至可视区数百）
- 清理 file-viewer 系列插件的 ElementPlus/Vue 类型断言（`createXxxViewer` 返回类型改由推导，移除 `as unknown as` / `never`）
- 发布类型一致性断言（vitest typecheck），漂移即编译失败
- 发布类型对齐真实前端实现，修正六处漂移
- 前端单测超时抖动治理（`testTimeout` 10s + `maxWorkers` 8）

---

## v3.0.0-beta6 (2026-08-13)

### ✨ 新增功能

#### 主题系统插件化

- 新增插件主题注册能力：插件通过 `useTheme.registerTheme` 注册 `ThemeDefinition`（`name`/`label`/`className`/`css`），主题切换按钮由「赛博/亮色」二元切换改为下拉框，可列出并切换全部已注册主题
- `useTheme` 重构：新增 `themes` / `activeTheme` / `setTheme` / `registerTheme`，`isCyber` 改为计算属性（用于控制赛博特效显示）
- 插件提供的主题 CSS 由主项目注入 `<style data-theme="name">`（按 id 去重，插件重载时覆盖）
- 插件注册晚于主应用启动时，若持久化主题名与之匹配则立即应用，不覆写 localStorage 存储值

#### 插件发现页增强

- 搜索支持分页：后端 `GET /api/plugins/search` 新增 `page`/`pageSize` 参数，返回 `{ total, results }`；前端新增页码条与每页 20/50/100 切换
- 版本下拉框标注已安装版本：后端 `GET /api/plugins` 返回插件 `version`（读取 package.json），下拉选项标注「最新」「当前」，同一版本合并为「最新 · 当前」

#### gh-pages demo 集成主题插件

- 插件 `backgrounds.ts` 静态资源地址改为 esbuild `define` 可注入（`__MIKU_API_BASE__` / `__MIKU_LOGO_URL__`），`build.mjs` 新增 `--demo` 产出 `dist/frontend.demo.js`，资源前缀烘焙为 `/file-manager/`（gh-pages 项目站点无后端）
- 新增 `scripts/sync-demo-plugins.mjs`：`build:demo` 串接构建插件 demo bundle，并同步 bundle 与静态资源到 `frontend/public`（产物已 gitignore）
- 新增 `frontend/src/demo/plugins.ts`（`DEMO_PLUGINS` + `DEMO_DEFAULT_THEME`），mockHandlers 虚拟化 `/api/plugins` 列表与 load/unload 接口，demo 插件可出现在插件管理页并支持启停
- `pluginLoader` 在 `VITE_DEMO_MODE=true` 时跳过 `/api/plugins` 直接加载内置静态插件；`main.ts` 无主题偏好时默认应用 miku 主题
- 配套测试：pluginLoader demo 分支、mockHandlers 插件接口及测试 fixture

### 🐛 Bug 修复

- 修复离开主页后文件选中状态残留，导致批量操作标签在其他页面/再次返回时仍显示的问题（`onUnmounted` 清空选择）
- 修复移动文件对话框路径自动定位的死循环与定位失效：等待节点注册/懒加载改为带超时轮询，路径规范化与 `node-key` 对齐，根目录直接滚动到顶部

### 🎨 样式优化

- hatsune-miku 主题面板默认透明度改为 10%、模糊度改为 0px，毛玻璃效果更通透

### 🔧 工程改进

- 合并 test 与 release 为单一 workflow（测试通过后执行 release），删除独立的 test workflow
- release 后显式触发 publish 与 deploy-gh-pages（GITHUB_TOKEN 创建的 tag 不触发 push 事件）
- 修复 test job 缺少 test 插件构建产物导致的 CI 失败
- 拆分 `install:all-demo` 脚本：gh-pages 构建改用其安装主题插件依赖（根 + 前端 + 后端 + 主题插件），普通 `install:all` 不再安装插件依赖

### 📝 文档

- 新增插件编写规范文档 `plugin-design.md`（含 ctx API、构建发布、静态资源两种模式）

---

## v3.0.0-beta5 (2026-08-11)

### 🏗️ 架构变更

#### 三层测试体系 + CI 接入

- **后端单元/集成测试**（Vitest + supertest）：214 个用例，覆盖鉴权（session/中间件/登录/限流）、文件操作（列表/下载/重命名/移动/删除/批量删除/压缩/路径穿越防护），并扩展覆盖配置/CLI/错误中间件/插件加载/文件路由/终端服务/包管理器/文件服务/插件加载监听与托管服务
  - 测试隔离：`CONFIG_PATH` / `LOG_DIR` / storageRoot 指向临时目录，不触碰真实数据与日志
  - `backend/vitest.config.ts` + `backend/test/setup.ts`；测试文件从 tsc 构建中排除（`tsconfig.json`）
- **前端组件测试**（Vitest + @vue/test-utils + jsdom）：197 个用例，覆盖 API/store/组件/组合式函数/视图/路由/插件加载/脚本运行及格式化工具函数
  - `frontend/vitest.config.ts` + `frontend/test/setup.ts`（Element Plus 全局挂载、jsdom 布局/API mock）
- **端到端测试**（Playwright）：22 个用例，覆盖登录认证、文件浏览/新建/重命名/删除、未登录安全防护、任务、日志/配置/插件管理页面
  - 独立测试配置 `e2e/fixtures/config.yml`（token `e2e-token-123`），数据由 `e2e/prepare-data.mjs` 重建
  - 登录会话通过 storageState 复用（`e2e/tests/auth.setup.ts`），避免触发后端登录限流
- **覆盖率报告**：接入 Vitest v8 provider，新增 `test:coverage` / `test:coverage:backend` / `test:coverage:frontend` 脚本
- **CI 接入**：新增 `.github/workflows/test.yml`，push / PR 时运行三层测试（node 22）
- 根 `package.json` 新增 `test` / `test:backend` / `test:frontend` / `test:e2e` 脚本
- test 插件发布 v0.2.0 / v0.3.0 版本，用于验证版本切换与托管服务场景

### ✨ 新增功能

#### 插件托管服务机制

- 新增 `ManagedServiceSpec` 与 `BackendPluginContext.manageService/startService/stopService/waitForService/isServiceRunning`：插件可注册启停可管理、状态可查询的托管服务，支持服务级依赖等待（`dependsOn`）
- 启动时按依赖分层恢复 `config.yml` 中 `startedServices` 记录的服务（不阻塞服务器监听），插件热重载后自动恢复托管服务，卸载插件时停止其服务
- smb 插件注册托管服务：`canAutoStart` 用 `sudo -n` 预检避免 PTY 挂起等待密码；start/stop 走托管包装并持久化 `startedServices`，重启文件管理器后 smbd 自动恢复
- `saveSmbConfig` 合并保留插件配置系统字段（`enabled` / `source` / `startedServices`），避免整段覆盖丢失

### 🐛 Bug 修复

- 修复 npm 插件包丢失时删除报错 not found：来源 npm 的插件若包已不在磁盘上（如手动清理 node_modules），删除时仅清理 config.yml 配置并跳过 npm uninstall
- 修复本地插件解析：优先解析 `plugins/` 本地开发目录，避免 node_modules 中同名包被 scope 扫描误匹配（如 `@playwright/test` 命中插件 "test"）

### 🔄 改进优化

- 简化 CI 触发：publish npm 与 deploy gh-pages 改为仅由 `v*` tag 推送触发，移除 `workflow_run` 双触发及守卫条件，保留 `workflow_dispatch` 手动触发

---

## v3.0.0-beta4 (2026-08-05)

### ✨ 新增功能

#### 插件版本下拉选择

- 搜索 npm 插件后自动获取该包已发布版本列表，通过下拉框选择（替代手动输入），最新版标记"最新"
- 下拉支持输入过滤与自定义版本/tag，加载失败时可手动输入兜底
- 后端新增 `GET /api/plugins/versions` 接口，返回全部已发布版本（semver 降序）与 latest 版本

### 🐛 Bug 修复

- 修复 npm 插件被当作 extraneous 自动清除的问题：插件安装命令由 `--no-save` 改为 `--save-exact`，插件写入安装目录 `package.json` 的 `dependencies`（精确版本），后续在同一目录安装其他插件时不再被 npm 清理
- `--save-exact` 记录用户选择的精确版本，避免后续 `npm install` 意外升级
- 卸载接口默认 `--save` 行为，自动从 `dependencies` 移除条目，无需额外改动
- 版本切换（已安装 npm 插件重装新版本）自动更新 `dependencies` 中的版本

> 注意：修复前通过 `--no-save` 安装的插件（extraneous 状态）需手动重新安装一次。

---

## v3.0.0-beta3 (2026-08-05)

### 🏗️ 架构变更

#### 插件加载统一为 CJS

- 后端插件统一使用 CJS `require` 加载，**v3 起不再支持 ESM 插件**（`type: module`），删除 `nativeImport`/`new Function` 分支
- 已通过 npm 安装的 ESM 插件需升级为 CJS 版本后重新安装，否则无法加载
- 插件前端资源不受影响：仍由 esbuild 打包为浏览器 ESM，经 `import()` 动态加载
- smb 插件移除 `type: module`，tsconfig（NodeNext）下自动编译为 CJS；相对导入补 `.js` 扩展名

### ✨ 新增功能

#### 插件自动加载

- `GET /api/plugins` 自动加载 `config.yml` 中 `enabled=true` 但尚未加载的插件，单个插件加载失败不影响其他插件和列表返回

#### 插件加载兼容性

- `getInstallFn` 兼容函数直出（`export default function`）模式

### 🐛 Bug 修复

- 修复并行加载时插件服务注册归属竞态：`registerService` 通过 `currentInstallingPlugin` 直接归属当前插件，避免 `___loading___` 占位符被先完成 install 的插件抢走（曾导致 smb 热重载报 `Service "smb" is already registered by plugin "test"`）；install 失败按归属清理
- 修复 `resolvePluginRoot` 本地分支在 npm 安装后 config 尚未写入 `source` 时的解析回退（fallback 到 pluginInstallDir）
- 修复 smb 配置合并：`getSmbConfig` 使用 spread 合并默认值，避免部分字段为 `undefined` 导致 `.some()`/`.map()` 崩溃
- 修复 smbd 因缺失 ncalrpc 目录退出：`generateSetupScript` 添加 `mkdir -p /run/samba`

### 🔄 改进优化

- 插件热重载 `cacheBust` 从"复制单个入口文件"改为"复制整个 dist 目录"（`fs.cpSync`），支持多文件 CJS 插件（如 smb 的 `require('./smbManager.js')`）相对依赖解析
- 热重载临时目录 30 秒延迟清理，兼容 install 异步引用相对依赖

---

## v3.0.0-beta2 (2026-07-28)

### ✨ 新增功能

#### npm 插件市场

- 新增 npm 插件搜索/安装/卸载/删除完整生命周期管理
- 搜索：通过 `keywords:file-manager-plugin` 在 npm registry 查询可用插件
- 安装：支持指定版本安装、强制模式（`--legacy-peer-deps` 绕过 peer dependency 冲突）
- 卸载：npm uninstall + config.yml 配置自动清理
- 删除：禁止删除本地开发插件（`plugins/` 目录），仅允许删除 npm 插件

#### 插件 source 字段

- 新增 `source` 字段（`local` / `npm`）区分插件来源，持久化到 config.yml
- 同名本地插件和 npm 插件可共存，通过 source 切换启用哪个
- 安装 npm 插件时不覆盖本地同名插件的配置值

#### 统一插件安装目录

- 新增 `pluginInstallDir` 配置项，npm 插件统一安装到此目录
- 开发环境默认 `cwd/node_modules`，生产环境默认 `~/.file-manager/node_modules`
- 系统配置页面（ConfigView）支持可视化修改 npm 安装目录

### 🐛 Bug 修复

- 修复 `/plugins-assets` 静态资源路由硬编码指向本地 `plugins/` 目录，导致 npm 插件前端资源无法正确加载
- 修复前端安装/删除插件后需手动刷新才能看到变更的问题（自动刷新）
- 修复 `loadPluginFrontend` 相同 URL 被浏览器 ES Module 缓存导致切换版本后仍加载旧模块的问题

### 🔄 改进优化

- 安装/删除插件后自动刷新页面，避免手动刷新
- 删除接口 npm uninstall 统一使用 `pluginInstallPrefix`（与安装路径一致）

---

## v3.0.0-beta1 (2026-07-24)

### 🏗️ 架构变更

#### 插件系统

- SMB 功能从主项目提取为独立插件 `file-manager-plugin-smb`
- 插件加载器支持 4 级查找策略：精确匹配 → `file-manager-plugin-` 前缀 → scoped 包内查找 → `plugins/` 本地目录
- 新增 `resolvePackageRoot` 辅助函数绕过 `exports` 字段限制
- 插件后端上下文统一从 `@mqn00/file-manager/plugin` 导入 express 类型，消除插件构建报错
- 插件示例目录 `plugins/test` 提供开发参考

#### 插件管理界面

- 前端新增插件管理页面（`/plugins`），展示已配置插件列表
- 支持运行时加载/卸载/重载插件
- 标记插件来源：npm 包 或 本地开发（`local` 字段穿透到前端展示）
- 已加载插件的前端页面通过动态 import 渲染

### 🔧 开发工具链

- 后端开发模式从 `ts-node` 切换为 `tsx watch`，支持热加载

---

## v2.9.0 (2026-07-17)

### ✨ 新增功能

#### SMB 局域网共享

- 新增 SMB 协议支持，可通过局域网共享文件夹
- 基于系统 Samba（smbd），非特权端口 1445 运行，无需 root 权限
- 前端新增 SMB 管理页面（`/smb`），支持启停控制、全局设置、共享 CRUD
- 后端新增 SMB 服务管理器，自动生成 `smb.conf` 并管理 smbd 进程生命周期
- Samba 未安装时前端友好提示，不阻塞应用正常使用

---

## v2.8.0 (2026-07-17)

### ✨ 新增功能

#### Electron 桌面应用

- 新增 `electron/` 目录，包含主进程 (`main.ts`) 和预加载脚本 (`preload.ts`)
- 新增 `electron-builder.yml` 构建配置，支持 Linux AppImage 和 deb 格式
- Electron 模式下自动禁用 CSP 限制、绑定 `127.0.0.1` 防止外部访问
- 新增 `npm run electron:dev` / `electron:start` / `electron:build` 开发/启动/打包命令
- 构建产物：AppImage (~108MB) + deb (~75MB)

#### GitHub Actions Release 增强

- Release 工作流新增 Electron 构建步骤 (`npm run electron:build`)
- Release 附件从仅 `.tar.gz` 扩展为 `.tar.gz` + `.AppImage` + `.deb`
- Node 版本从 20 升级到 22

### 🔄 改进优化

- 根 `package.json` 添加 `"type": "module"`，统一 ESM 模块规范
- `scripts/dev.js` 和 `scripts/release.js` 从 CJS 转换为 ESM
- `backend/src/cli.ts` 适配 `createServer` 导出模式
- `.gitignore` 新增 `dist-electron/`、`release/` 排除项

---

## v2.7.1-test.1 (2026-07-16)

- 测试：GitHub Pages demo 部署 + npm 发布完整流水线

---

## v2.7.0 (2026-07-16)

### 🐛 Bug 修复

- 修复 SSE 压缩接口 `GET /zip` 改为 `POST /zip`，前端改用 `fetch` + ReadableStream 携带认证头
- 修复下载功能 `window.open` 改为 `fetch` + `blob` 携带认证头，解决认证失效问题
- 修复登录后未跳转回原页面，现在读取 `redirect` 查询参数正确回跳
- 修复路径遍历漏洞：检测 `..` 路径段，拒绝非法路径访问
- 修复移动文件 handler 中 `fromPath`/`toPath` 变量作用域问题（移到 try 之前）
- 修复前端日志页面幽灵"复制"选项
- 修复虚拟文件系统中文件大小异常显示
- 修复日志页面多余的 HTML 结束标签导致编译失败
- 优化文件/文件夹操作提示样式（mobile-style → 标准位置）

### 🔄 改进优化

- 后端统一使用结构化日志（`LogEntry` 接口），替代原始字符串行
- 日志自动清理：支持配置保留天数，启动时自动删除过期日志
- 前端日志页面适配结构化数据，移除前端的 `parseLogLine` 解析逻辑
- 前端日志卡片宽度改为响应式，自适应窗口大小
- 移除 `errorHandler` 中间件冗余的 `console.error`，统一通过 `log()` 输出
- 文件移动/压缩错误改用 `log()` 记录，移除 `console.error`
- 导出 `isVirtualFs`，消除 `fileService.ts` 中的重复定义
- 目录复制改为流式传输（`createReadStream` + `pipeline`），替代同步读写法
- 右键菜单加入视口边界检测，避免溢出屏幕
- `SciFiBackground` 从 `v-if` 改为 `v-show`，避免重复初始化 Three.js
- 移动对话框 `PathSelector` 排除源目录及其子目录
- 日志系统新增 `other` 操作类型，记录所有错误/失败操作

### ✨ 新增功能

- **设置页面日志清理配置**：可选启动时清理、保留天数下拉选择、立即执行清理
- 后端新增 `POST /api/logs/clean` 清理接口
- 日志配置（`cleanupOnStartup` / `retentionDays`）支持 `config.yml` 持久化和热加载
- npm 包补充 `repository`、`license`、`keywords` 字段
- 新增 `LICENSE` MIT 许可证文件
- **GitHub Pages Demo 部署**：构建 demo 模式前端，所有 API mock，可交互浏览文件管理界面
  - `VITE_DEMO_MODE=true` 启用 mock 拦截器，自动跳过认证
  - 模拟 3 层嵌套文件树、系统信息、配置、日志等数据
  - 支持文件浏览、创建文件夹、删除、重命名、移动（模拟进度）、主题切换
  - 路由切换 Hash 模式兼容 GitHub Pages，压缩/下载操作提示不支持
  - tag 推送自动构建部署到 `gh-pages` 分支
  - `npm run build:demo` / `npm run preview:demo` 本地预览

### 🔧 工程改进

- 升级 ESLint 及相关 lint 依赖版本

---

## v2.6.0 (2026-07-15)

### ✨ 新增功能

#### npm 包发布支持

- 新增 CLI 入口 `backend/src/cli.ts`，支持 `file-manager` 全局命令（`-p`/`-c`/`-d`/`--daemon` 等选项）
- 新增 `backend/README.md`，提供 npm 安装和使用说明
- `backend/package.json` 配置 `bin`、`files`、`prepublishOnly` 等发布字段
- 新增 `.github/workflows/publish.yml`，推送 `v*` 标签时自动 `npm publish` 至 `@mqn00/file-manager`
- `scripts/release.js` 版本 bump 同步更新 `backend/package.json`

### 🔧 工程改进

- Node.js 最低版本要求从 >= 18 提升至 >= 22

# 变更日志

## v2.5.1 (2026-07-15)

### ✨ 新增功能

#### 日志查询增强

- 后端新增 `GET /api/logs/dates` 接口，返回有日志的日期列表
- 后端 `GET /api/logs` 支持 `startDate`/`endDate` 参数进行区间查询
- 前端日志页面单日期选择器改为日期区间选择器（daterange）
- 前端通过 `disabledDate` 禁用无日志日期（本地时间格式化修复时区偏移）

### 🔧 工程改进

#### 跨平台适配（Windows 兼容性）

- 后端引入 `systeminformation` 依赖，替代所有 `execSync` Linux 专有命令调用
- `system.ts` 重构：`lscpu`/`sysctl`/`df`/`lsblk` 替换为跨平台 API
- CPU 频率四级回退链：`si.speed` → `si.speedMax` → `lscpu`(Linux) → `os.cpus()`
- 磁盘设备路径按平台适配（Linux `/dev/sda`，Windows `C:`）
- `safePath.ts` 默认回退路径 `'/'` → `process.cwd()`，`startsWith('/')` → `path.isAbsolute()`
- `config.ts` `storageRoot` 默认值 `'/'` → `process.cwd()`

### 📝 文档

- 更新 API 文档，补充日志区间查询和可用日期接口说明

---

## v2.5.0 (2026-07-08)

### ✨ 新增功能

#### 操作日志系统

- 后端新增日志工具，按天切块写入 `logs/YYYY-MM-DD.log`
- 记录文件移动、重命名、删除、创建文件夹、登录/认证等操作
- 新增 `GET /api/logs` 查询接口，支持按日期、级别、操作类型、关键词筛选和分页
- 前端新增日志查询页面（日期选择、筛选、分页表格）
- UTC 时间自动转换为浏览器本地时区显示
- Toolbar 新增日志导航按钮

#### 硬盘信息增强

- 多分区硬盘容量汇总显示（之前只显示第一个分区）
- 硬盘容量合并为单个 el-progress 展示，根据使用率变色（≤65% 蓝色、65%-85% 黄色、>85% 红色）
- 鼠标悬浮进度条显示各分区详情（挂载点、使用率、已用/总量）

### 🐛 Bug 修复

- 修复空文件夹计算大小后重复显示计算按钮的问题
- 修复移动文件前检查目标目录同名冲突，有冲突则取消操作
- 修复 helmet 默认启用 HSTS 导致生产环境强制 HTTPS 重定向
- 修复 helmet 默认启用 upgrade-insecure-requests 导致 HTTP 资源被升级为 HTTPS
- 修复 helmet 默认启用 COOP/COEP/CORP 跨域安全头在 HTTP 环境下的警告

### 🎨 样式优化

- 赛博主题适配 el-table（表头、斑马纹、悬停行、选中行）
- 赛博主题适配 el-pagination（按钮、激活状态）
- 赛博主题适配 el-tag（info/warning 变体）

### 📝 文档

- 更新 API 文档，补充日志、文件夹大小、磁盘分区接口说明

---

## v2.4.3 (2026-07-08)

### ✨ 新增功能

- 文件夹大小按需计算，进入目录时自动触发
- 前端适配文件/文件夹重命名功能
- 路径选择器自动滚动到当前文件位置

### 🐛 Bug 修复

- 修复 PathSelector 懒加载树展开逻辑，逐级加载并展开到目标路径
- 修复移动对话框默认定位到源文件所在目录
- 修复移动文件时源和目标目录相同导致文件被删除的问题
- 修复大文件夹计算超时处理，超时显示提示文字
- 修复 calculateDirSize 异步化，避免事件循环阻塞
- 修复"取消选择"按钮文案

### 🔒 安全加固

- 为 file/folder/system 路由添加认证中间件
- 为 renameFile 和 createFolder 添加路径安全校验
- 使用 crypto.randomBytes 替换 Math.random 生成会话令牌
- move 接口从 GET 改为 POST
- 添加 helmet 安全头、CORS 限制、JSON body 大小限制
- 错误处理区分用户验证错误与内部错误，不再向客户端暴露内部错误信息
- CLI 安全警告 + 配置脱敏改为前 3 位

---

## v2.4.2 (2026-07-07)

### ✨ 新增功能

#### 工具栏增强

- 选中文件时在工具栏显示已选文件的 `el-tag` 列表
- 已选文件 `el-tag` 悬浮时展示完整信息（名称、路径、类型、大小、修改时间）
- 工具栏新增"取消选择"按钮，一键取消所有已选文件

#### 硬盘信息

- 硬盘信息支持显示多个挂载点
- 硬盘信息显示制造商和型号

### 🐛 Bug 修复

- 修复文件表格表头固定的问题

---

## v2.4.1 (2026-07-06)

### ✨ 新增功能

#### 赛博主题全面适配

- 新增 el-card、el-divider、el-input-number、el-tag、el-table 选中行、el-loading mask、el-form-item、el-button text 等组件的赛博主题样式
- 新增 el-select 触发器和下拉菜单的赛博主题样式
- 新增 el-button 基础 CSS 变量覆盖，确保所有按钮类型继承赛博主题色
- 新增浏览器自动填充密码的背景色覆盖

### 🐛 Bug 修复

#### 文件下载

- 修复下载中文文件名导致的 `Invalid character in header content` 错误，使用 RFC 5987 编码
- 修复下载后文件选中状态和 toolbar 消失的问题，保留选中状态方便继续操作

#### 硬盘信息

- 修复已挂载硬盘显示为"未挂载"的问题，递归查找分区的挂载信息
- 修复硬盘文件系统类型显示为 unknown 的问题，使用 `df -T` 替代 `df -B1`

#### 赛博主题

- 修复 ElMessage/ElMessageBox 按需导入样式缺失导致布局错乱的问题
- 修复 el-tree 展开箭头点击后选中样式为白色的问题
- 修复 PathSelector 目录选择器选中样式为白天主题的问题
- 修复返回按钮 hover 背景为白色的问题
- 修复浏览器自动填充密码背景为白色的问题

---

## v2.4.0 (2026-07-02)

### ✨ 新增功能

#### 系统信息页面

- 新增系统信息页面（`/system`），展示服务器运行状态
- **操作系统信息**：类型、平台、架构、版本、主机名、运行时间
- **CPU 信息**：型号、核心数、基础频率（通过 `lscpu` 获取）
- **内存信息**：总量、已用、可用
- **硬盘信息**：设备名、挂载点、文件系统类型、总量、已用、可用
- **Node.js 信息**：版本号、进程 ID

#### 多硬盘选择

- 硬盘信息支持选择不同磁盘查看，使用 `lsblk` 获取所有磁盘设备
- 当系统存在多个磁盘时，硬盘卡片头部显示选择框
- 未挂载的磁盘也会显示，容量信息从 `lsblk` 获取

#### 后端新增接口

- 新增 `GET /api/system` 系统信息接口，返回 OS、CPU、内存、硬盘列表、Node.js 信息
- 硬盘接口返回 `disk`（默认磁盘）和 `disks`（所有磁盘列表）

#### UI 改进

- 工具栏新增"系统信息"按钮（Monitor 图标），位于主题切换和设置按钮之间
- 系统信息页面采用卡片式布局，自动适配赛博/亮色双主题

### 🐛 Bug 修复

#### CPU 频率获取

- 修复 CPU 频率返回 0 的问题，改用 `lscpu | grep "CPU MHz"` 获取基础频率
- 移除不准确的实时频率显示

---

## v2.3.0 (2026-05-27)

### ✨ 新增功能

#### 认证系统

- 新增令牌登录页面，首次访问需输入配置的访问令牌
- 基于内存 Session 的认证机制，支持登录有效期控制
- 令牌修改后所有已登录会话立即失效，需重新登录
- 路由守卫拦截未认证请求，自动跳转登录页
- 所有 API 请求自动注入 `Authorization: Bearer` 头部

#### 系统配置

- 新增配置页面（`/config`），支持在线修改系统配置
- **访问令牌**：修改后所有会话立即失效
- **登录有效期**：1\~720 小时可配置，新登录生效
- **文件存储根目录**：支持自定义文件操作范围，修改后实时生效

#### 后端配置系统

- 新增 `config.yml` YAML 配置文件，统一管理系统参数
- 配置文件热加载：`fs.watchFile` 监听文件变更，1 秒内自动生效无需重启
- 配置读写 API + 脱敏输出（令牌仅显示首尾 2 位）

#### GitHub Actions 自动发布

- 新增 `.github/workflows/release.yml`
- push master 时自动读取 `package.json` 版本号创建 Git Tag
- 从 CHANGELOG.md 提取对应版本段落作为 Release 描述
- 构建并打包 `file-manager.tar.gz` 附加到 Release
- 已存在的 Tag 自动跳过，防止重复发布

### 🔄 改进

#### storageRoot 接入实际文件逻辑

- `safePath.ts` 从静态 `BASE_DIR` 改为动态读取 `config.yml` 配置
- 配置页修改存储根目录后所有文件操作立即受限，无需重启

#### 配置页返回按钮

- 配置页新增返回按钮，方便回到文件列表主页

### 🐳 Docker 支持

- 新增 `Dockerfile`：基于 `node:22-alpine3.20`，通过 tar.gz 分发包部署，暴露 10000 / 3000 端口
- 新增 `docker.sh`：预配置的运行脚本，含宿主机目录挂载、UID 映射和端口映射
- 新增 `.dockerignore`：排除 `node_modules`、`config.yml`、构建产物等

### 🔧 工程修复

- 新增 `env.d.ts`，修复 `.vue` 模块 TypeScript 类型声明缺失导致的 lint 报错
- `tsconfig.json` 添加 `jsxImportSource: "vue"`，修复 Vue 模板中 JSX 元素类型报错
- 修复 `config.yml` 路径：`../../config.yml` 更正为 `../config.yml`

### 🐛 Bug 修复

#### 损坏的符号链接导致列表加载失败

- `GET /api/files` 遇到目标不存在的符号链接时不再抛出 `ENOENT` 错误
- 改用 `lstat` + `stat` 双检测：`stat` 失败时回退到 `lstat` 的元数据，标记 `broken: true` 正常返回
- `calculateDirSize` 同样跳过损坏的符号链接，避免压缩功能中断
- 前端损坏文件显示为红色「符号链接，目标不存在」标签，禁止勾选和点击进入

### 🔧 代码重构

基于架构审查报告，对前后端进行全面重构。

#### 后端

- `GET /*` 重命名为 `GET /download/*`，添加醒目警示注释防止路由顺序隐患
- 新增 `middleware/asyncHandler.ts`：包装器消除路由 handler 重复的 `try/catch` 模式
- 新增 `middleware/errorHandler.ts`：统一错误处理中间件，集中日志输出和 500 响应
- `routes/files.ts` 和 `routes/folders.ts` 非 SSE 路由全部改用 `asyncHandler`，减少 \~40 行样板代码
- `app.ts` 注册统一错误处理中间件

#### 前端

- `HomeView.vue` 排序逻辑抽出为 `composables/useFileSort.ts`（-50 行）
- `HomeView.vue` 右键菜单逻辑抽出为 `composables/useContextMenu.ts`（-20 行）
- `fileStore` 选中态从局部 ref 移入 store，新增 `selectedFileInfos` / `isSingleFileSelected` / `isSingleFolderSelected` 计算属性
- 去重 `FileItem` 类型定义，统一从 `types/index.ts` 导入
- 新建 `constants/index.ts` 集中管理 `session_token` / `file-manager-theme` 等魔法字符串
- `composables/useFileProgress.ts` 中 EventSource 创建/解析逻辑移至 `api/file.ts`（新增 `moveFileAsync` / `zipFolderAsync`），composable 只保留状态管理
- `auth.ts` store 空 catch 块改为 `console.debug` 保留调试信息

### 📊 统计

| 模块  | 新增文件 | 改动文件 | 新增接口 |
| ----- | -------- | -------- | -------- |
| 后端  | 5        | 4        | 4        |
| 前端  | 7        | 3        | —        |
| CI/CD | 1        | —        | —        |

---

## v2.2.0 (2026-05-26)

### ✨ 新增功能

#### 批量操作

- 文件表格新增多选功能，支持批量选择文件/文件夹
- 中间栏新增批量操作栏，选中文件时显示操作按钮
- 新增 **批量删除**：选中多个文件后一次性删除，显示成功/失败统计
- 新增 **批量移动**：选中多个文件后逐一移动到目标目录，SSE 实时反馈总进度
- 新增 **下载**按钮（仅选中单个文件时可用）
- 新增 **压缩**按钮（仅选中单个文件夹时可用）

#### 后端新增接口

- 新增 `POST /api/files/batch-delete` 批量删除接口

### 🔄 交互重构

#### 操作入口从行内移至中间栏

- FileTable.vue 移除行内操作列（压缩/移动/删除/下载按钮）
- 所有文件操作统一通过中间栏批量操作栏触发
- 删除/移动支持多选和单选；下载/压缩仅支持单选

#### 组件增强

- Toolbar.vue 新增批量操作栏，根据选中类型动态显示按钮
- MoveFileDialog.vue 新增批量模式支持，显示"已选择 N 个文件/文件夹"
- useFileProgress.ts 新增 `showBatchMoveDialog()` 和 `moveFiles()` 批量移动方法

### 🐛 Bug 修复

- **修复文件移动数据丢失风险**：将源文件删除从 `readStream.on('end')` 移至 `writeStream.on('finish')`，确保目标文件写入完成后再删除源文件，避免数据不完整
- **修复移动对话框文件夹选择器被裁剪**：PathSelector 内嵌对话框改为 `append-to-body`，`top="5vh"` 置顶打开；移动对话框 body 添加 `max-height: 70vh` 可滚动

### 🎨 科幻主题改造

#### Three.js 动态背景

- 新增 `SciFiBackground.vue` 组件，引入 Three.js 渲染全屏动态背景
- **星空**：1200 颗四色粒子（青/品红/蓝/白）缓慢旋转漂移
- **极坐标网格**：青色半透明网格持续旋转
- **浮动光球**：5 个发光球体正弦波浮动
- **光束**：3 条旋转细光束脉动
- 相机视角对准文件列表区域

#### 赛博朋克全局主题

- App.vue 定义 CSS 变量（`--cyber-cyan`、`--cyber-panel` 等暗色配色）
- 覆盖 Element Plus 全部组件样式：Dialog / Button / Input / Message / MessageBox / Progress / Tree / Select / Scrollbar
- 所有面板采用毛玻璃效果（`backdrop-filter: blur`），低不透明度让 3D 背景透出
- 文字色提升亮度保证可读性

#### 组件风格统一

- Toolbar / FileTable / 所有 Dialog / ContextMenu / PathSelector 统一采用赛博朋克暗色主题
- 主色调青 `#00f0ff`，辅色调品红 `#ff00ff`，面板背景 `rgba(10,18,40,0.35)`
- 复选框、按钮、选中态、悬停态均改为青色发光风格

#### 主题切换

- 新增 `useTheme.ts` 组合函数，实现一键切换赛博/亮色双主题
- 基于 CSS 自定义属性方案：`:root` 定义亮色默认值，`html.cyber` 覆盖为赛博值
- 工具栏新增主题切换按钮（Moon/Sunny 图标），当前模式标签动态显示
- SciFiBackground 随主题切换自动显隐（亮色主题下隐藏 Three.js 背景）
- 主题偏好持久化到 `localStorage`，刷新保持选择，首次默认赛博主题
- 全部组件样式由硬编码 `--cyber-*` 迁移为双主题 `--app-*` CSS 变量，自动适配

### 📊 统计

| 模块 | 新增接口         | 改动文件             |
| ---- | ---------------- | -------------------- |
| 后端 | 1 (batch-delete) | 3 文件               |
| 前端 | —                | 10 文件              |
| 文档 | —                | API.md, CHANGELOG.md |

---

## v2.1.0 (2026-03-24)

### ✨ 新增功能

#### 文件/文件夹移动改进

- 新增 `PathSelector` 组件，使用树形选择器代替手动输入路径
- 移动对话框支持多级文件夹选择，点击展开子目录
- 移动操作显示实时进度、传输速度和预计剩余时间
- 使用 SSE 流式传输实时反馈移动进度

#### 文件排序功能增强

- 新增大小排序选项
- 默认排序改为按类型排序（文件夹在前）
- 排序逻辑优化：先文件夹后文件 > 按指定字段 > 按名称
- 排序方向图标整合到选择框内，界面更简洁

#### 时间显示优化

- 文件修改时间从 ISO 格式改为 `YYYY-MM-DD HH:MM:SS` 格式
- 更易读的日期时间显示

### 🐛 Bug 修复

- 修复开发模式启动失败问题（使用 npm run dev 启动后端）
- 修复跨设备移动文件失败问题（EXDEV 错误）
- 修复路径处理问题，支持绝对路径和相对路径
- 修复后端路由顺序，确保 `/move` 路由在通配符之前

### 🔄 代码重构

#### 后端模块化重构

- 新增 `types.ts` 全局类型定义
- 新增 `utils/safePath.ts` 路径安全工具
- 新增 `utils/sse.ts` SSE 工具函数
- 新增 `services/fileService.ts` 业务逻辑层
- `files.ts`: 280 行 → 147 行 (精简 47%)
- `folders.ts`: 60 行 → 25 行 (精简 58%)

#### 前端模块化重构

- 新增 `composables/useFileProgress.ts` 进度管理
- 新增 `utils/format.ts` 格式化工具
- 拆分 `Dialogs.vue` 为三个独立对话框组件
- `HomeView.vue`: 230 行 → 210 行
- `FileTable.vue`: 110 行 → 95 行

### 📊 统计

| 模块     | 新增文件 | 删除文件 | 代码变化         |
| -------- | -------- | -------- | ---------------- |
| 后端     | 4        | 0        | +597, -729       |
| 前端     | 6        | 1        | +759, -373       |
| **总计** | **10**   | **1**    | **+1356, -1102** |

### ✅ 兼容性说明

- API 接口保持不变
- 功能完全兼容 v2.0.0
- 无需修改任何使用代码

---

## v2.0.0 (2026-03-20)

详细更改见 <https://github.com/mqnu00/file-manager/blob/v2.0.0/backend/REFACTOR.md>

### 重大更新

#### 后端 TypeScript 重构

- 🔄 将后端从 JavaScript 迁移到 TypeScript
- 📦 添加完整的类型定义（FileInfo, SSEProgressMessage, ArchiveLocals 等）
- 🔧 使用严格模式确保类型安全
- 📝 添加 REFACTOR.md 详细记录重构过程

#### 技术栈更新

**后端新增开发依赖**:

- `typescript` ^5.9.3
- `ts-node` ^10.9.2
- `@types/node` ^25.5.0
- `@types/express` ^5.0.6
- `@types/cors` ^2.8.19
- `@types/multer` ^2.1.0
- `@types/archiver` ^7.0.0
- `@types/mime-types` ^3.0.1

#### 构建流程改进

- 🏗️ 前端构建输出到 `backend/dist`
- 🏗️ 后端 TypeScript 编译输出到 `backend/dist`
- 📦 前后端统一输出到同一目录，简化部署

#### 脚本更新

```json
{
  "dev": "ts-node src/app.ts",
  "build": "tsc",
  "start": "node dist/app.js"
}
```

#### 文件变更

- `backend/src/app.js` → `backend/src/app.ts`
- `backend/src/routes/files.js` → `backend/src/routes/files.ts`
- `backend/src/routes/folders.js` → `backend/src/routes/folders.ts`
- 新增 `backend/tsconfig.json`
- 新增 `backend/REFACTOR.md`

### 兼容性说明

- ✅ API 接口保持不变
- ✅ 功能完全兼容 v1.0.0
- ⚠️ 生产环境运行命令改为 `node dist/app.js`

---

## v1.0.0 (2026-03-19)

### 第一版目标

- [x] 文件目录查看
- [x] 创建文件夹
- [x] 移动文件
- [x] 压缩文件夹 (zip)
- [x] 面包屑导航（支持点击跳转任意层级）
- [x] 压缩进度显示和取消功能
- [x] 文件排序（名称/类型/修改时间，支持正序/倒序）
