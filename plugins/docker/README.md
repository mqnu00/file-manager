# file-manager-plugin-docker

[File Manager](https://github.com/mqnu00/file-manager) 的 Docker 管理插件：把 **容器 / 镜像 / 网络 / 挂载卷** 与守护进程状态做成一个可视化页面。

> **只读插件**：本插件不提供任何启停、删除、重启、进入容器、拉取镜像的入口，后端也不注册任何
> `POST/PUT/PATCH/DELETE` 路由。它只做采集与展示。

![概览](https://raw.githubusercontent.com/mqnu00/file-manager/master/plugins/docker/docs/overview.png)

![容器列表](https://raw.githubusercontent.com/mqnu00/file-manager/master/plugins/docker/docs/containers.png)

![容器详情](https://raw.githubusercontent.com/mqnu00/file-manager/master/plugins/docker/docs/container-detail.png)

## 功能

**概览**

- 容器总数 / 运行中 / 已停止 / 镜像 / 网络 / 数据卷 六个指标卡
- 容器状态分布条（运行中 / 已暂停 / 已停止，含占比）
- 存储占用（镜像 / 容器 / 数据卷 / 构建缓存）：大小、可回收空间、占总量的比例条
- 守护进程信息：服务端版本、API 版本、系统与内核、CPU / 内存、存储驱动、日志驱动、Cgroup、数据目录、Swarm 状态
- 可用驱动与安全选项

**容器**

- 列表：名称（含 compose 项目/服务标记）、镜像与启动命令、状态与健康标记、端口映射、实时 CPU / 内存占用条、网络、创建时间
- 过滤与搜索：按名称 / 镜像 / ID / compose 搜索，按状态筛选，可关闭 `docker stats` 实时采集
- **CPU / 内存排序**：点击表头循环「降序 → 升序 → 取消」，工具栏显示当前排序并可一键清除；无实时数据的容器（未运行 / 未采集）始终排在最后；未开启实时占用时点击排序会自动开启采集并提示
- 详情抽屉：基础信息、资源限制、单次采样的实时资源（CPU / 内存 / 网络 IO / 块 IO / 进程数）、健康检查记录、挂载、网络、环境变量、标签、**日志尾部**（100/200/500/1000 行可选，可复制）

**镜像**

- 列表：仓库:标签、镜像 ID、大小、**实际使用容器数**（按容器反查，`docker images` 自身不提供）、创建时间、悬空镜像标记
- **表头点击排序**：大小 / 使用容器 / 创建于（降序 → 升序 → 取消，工具栏显示状态并可一键清除）；默认顺序对齐 `docker images`（按仓库名，悬空镜像置后）
- 可只看悬空镜像
- 详情抽屉：大小、构建层数、架构、入口命令、默认参数、暴露端口、仓库标签与摘要、构建环境变量、标签、使用该镜像的容器

**网络**

- 列表：名称（compose / ingress / internal / IPv6 标记）、驱动、范围、子网 → 网关、已连接容器数、创建时间
- 详情抽屉：网络 ID、驱动程序属性、子网、已连接容器（IPv4 / IPv6 / MAC）、驱动选项、标签

**数据卷**

- 列表：卷名（匿名卷标记）、驱动、大小、使用该卷的容器、挂载点、标签
- 详情抽屉：驱动、范围、大小、链接数、挂载点（可复制）、使用该卷的容器与容器内路径、标签
- 可隐藏匿名卷；卷大小来自 `docker system df -v`

**其它**

- 顶栏导航入口（`__fm_nav_actions`），页面路由 `/plugin/docker`（需登录）
- 手动刷新 + 自动刷新（默认 10 秒，可在配置中关闭或调整，开关状态持久化到插件 KV）
- **加载态**：每个列表页签在「首次打开、拉取数据期间」显示与真实列宽对应的骨架屏（含「正在加载…」提示），数据到达后立即替换为表格；**刷新（含自动刷新）不出现任何加载态**，表格内容与滚动位置保持不动
- Docker 不可用（CLI 缺失 / daemon 未运行 / 无 socket 权限）时展示可排查的降级提示，而不是报错弹窗
- 主题自适应：所有颜色取自主应用主题令牌（`--app-*`），明暗与赛博主题自动跟随

## 安装

插件遵循 File Manager 的插件约定：`package.json` 的 `main` 指向后端入口，`exports["./frontend"]` 指向前端产物，`fileManagerPlugin` 声明宿主版本、配置项与前端页面路径。

### 方式一：链接本地目录（开发/本机部署推荐）

```bash
# 1) 构建（仓库内开发时先构建 backend，插件以 file:../../backend 解析宿主类型）
cd plugins/docker
npm install --registry=https://registry.npmmirror.com
npm run build

# 2) 链接到 File Manager 的插件目录（默认 ~/.file-manager/node_modules）
ln -sfn "$PWD" ~/.file-manager/node_modules/file-manager-plugin-docker

# 3) 在应用里加载插件（也可在「插件管理」页点启用，或重启服务）
curl -X POST http://127.0.0.1:10502/api/auth/login \
  -H 'Content-Type: application/json' -d '{"token":"<你的令牌>"}'
curl -X POST http://127.0.0.1:10502/api/plugins/load \
  -H 'Authorization: Bearer <sessionToken>' -H 'Content-Type: application/json' \
  -d '{"name":"docker"}'
```

链接方式加载的是**本地插件**，主应用会监听 `dist/` 变化并热重载后端；前端产物每次进页面都会带 `?_t=` 时间戳重新拉取，改完 `npm run build` 刷新页面即可。

### 方式二：放进插件安装目录

```bash
cd plugins/docker && npm run build
mkdir -p ~/.file-manager/node_modules/file-manager-plugin-docker
cp -r package.json dist ~/.file-manager/node_modules/file-manager-plugin-docker/
```

然后在插件管理中启用（或在 `config.yml` 的 `plugins` 段加入 `docker: { enabled: true, source: npm }` 后重启）。

### 运行要求

| 要求 | 说明 |
| --- | --- |
| Docker CLI | 运行 File Manager 的进程能执行 `docker` 命令（可用环境变量 `FILE_MANAGER_DOCKER_BIN` 指定绝对路径） |
| Socket 权限 | 该用户能访问 `/var/run/docker.sock`（通常需在 `docker` 组内），否则插件会提示无权限 |
| 宿主机版本 | `@mqn00/file-manager` >= 3.0.0 |
| 运行时依赖 | 无。后端只用 `child_process` 调 CLI，前端产物自包含（Vue / Element Plus 由宿主注入） |

## 配置

`config.yml` 中 `plugins.docker` 段（安装时按 `fileManagerPlugin.config` 的默认值写入）：

```yaml
plugins:
  docker:
    enabled: true
    source: local        # 或 npm
    refreshInterval: 10  # 自动刷新间隔（秒），0 = 不自动刷新
    logsTail: 200        # 容器详情默认拉取的日志行数（1-1000）
    showStats: true      # 容器列表默认是否采集 docker stats（关闭可显著提速）
```

## 接口

全部挂在 `/api/plugin/docker` 下，全部需要登录（`Authorization: Bearer <sessionToken>`）。
**只注册了 GET 路由。**

| 接口 | 说明 |
| --- | --- |
| `GET /settings` | 读取插件配置（refreshInterval / logsTail / showStats） |
| `GET /health` | 轻量探活，返回 docker 服务端版本 |
| `GET /overview` | 概览：`{ version, info, counts, disk, elapsedMs }` |
| `GET /containers?stats=1` | 容器列表（`stats=1` 附带实时 CPU/内存采样） |
| `GET /containers/:id` | 容器详情（含 env / 挂载 / 网络 / 资源限制 / 健康检查记录 / 单次 stats） |
| `GET /containers/:id/logs?tail=200` | 容器日志尾部（stdout+stderr 按时序合并） |
| `GET /images` | 镜像列表（`containers` 字段为实际使用容器数） |
| `GET /images/:id` | 镜像详情（配置、标签、暴露端口、使用该镜像的容器） |
| `GET /networks` | 网络列表（含子网与已连接容器） |
| `GET /volumes` | 数据卷列表（含大小与使用关系） |

约定：Docker 不可用时统一返回 **HTTP 200** + `{ "available": false, "error": "…" }`，前端只需处理这一种降级形态；参数非法返回 400，未登录 401。

## 实现说明

- **为什么用 CLI 而不是 dockerode**：插件跑在宿主的 `node_modules` 里，多一个原生/较重的依赖就多一份与宿主 Node 版本、编译环境的耦合。只读场景下 `docker … --format '{{json .}}'` + `docker inspect` 足以覆盖全部展示需求，且与 daemon 版本解耦。
- **为什么不解析 `docker ps --format '{{.Mounts}}'`**：该字段会被 CLI 截断（`monitor_influx…`），无法还原卷名；卷与容器的关系一律从 `docker inspect` 的 `Mounts[].Name` 反查。
- **端口去重**：同一映射会同时出现 `0.0.0.0` 与 `::` 两条绑定，展示层按 `端口/协议/宿主端口` 去重并优先保留 IPv4。
- **性能**：`docker stats --no-stream` 自身约 2~3 秒（两次采样），因此与 `inspect` 并行执行、容器 inspect 结果与列表结果各自带短 TTL 缓存并合并并发请求；关闭「实时占用」后列表耗时降到数百毫秒。
- **表格高度实测而非估算**：列表容器用 `ResizeObserver` 量出自身可用高度再交给 ElTable 的 `height`，因此表格恰好填满卡片、表头固定、表体内部滚动；早期版本用 `window.innerHeight - 常量` 估算 `max-height`，估算值一旦小于卡片真实高度，卡片底部就会空出一条（窗口尺寸/主题/缩放不同时都可能出现）。
- **排序为什么自己实现**：Element Plus 的 `sortable` 在降序时是整体反转数组，会把没有 stats 的容器翻到最前面；这里在 `filtered` 计算属性里排序（`src/sorter.ts` 共用状态机），空值恒定置后（`null` 始终最后），并把表头做成自定义 slot 以复用自己的升降序状态。
- **镜像行键**：`docker images` 中同一镜像的不同 tag 会输出多行且 **镜像 ID 相同**，因此表格的 `row-key` 必须用 `ID + 仓库:标签` 组合键——只用 ID 会让表格行复用错乱（重复行、排序结果不生效）。
- **前端产物**：`esbuild` 打成单个自包含 ESM 文件（约 63 KB），不含任何第三方 import —— 浏览器侧的 `import('/plugins-assets/docker/dist/frontend.js')` 没有模块解析能力。
- **图标**：内置十余个 1em 内联 SVG，不引入 `@element-plus/icons-vue`。

## 开发

```bash
npm install --registry=https://registry.npmmirror.com
npm run typecheck   # 后端（Node16 解析）+ 前端（Bundler 解析）双份类型检查
npm run build       # tsc 编译后端 → dist/*.js；esbuild 打包前端 → dist/frontend.js
npm test            # 后端接口测试（假 docker CLI）+ 页面渲染测试（jsdom + 真实 Vue/Element Plus）
```

```
plugins/docker
├── src
│   ├── backend.ts        # install(ctx)：路由注册、缓存、错误降级
│   ├── docker.ts         # docker CLI 传输层（execFile / 超时 / 错误翻译 / JSON 解析）
│   ├── map.ts            # inspect 原始 JSON → API 结构
│   ├── types.ts          # 前后端共享的数据结构
│   ├── host-types.ts     # 宿主 Vue / Element Plus 的类型门面（避免插件再装一份 vue）
│   ├── frontend.ts       # install(ctx)：样式 + 路由 + 顶栏入口
│   ├── page.ts           # 页面外壳：页头、页签、刷新与探测
│   ├── views/*.ts        # 概览 / 容器 / 镜像 / 网络 / 数据卷
│   ├── ui.ts             # 卡片、统计块、键值网格、表格等 render 函数构件
│   ├── icons.ts          # 内联 SVG 图标
│   └── style.ts          # 注入式样式（fmd- 前缀，只用主题令牌）
└── test
    ├── backend.test.mjs  # 假 docker CLI 驱动的接口测试
    ├── page.test.mjs     # jsdom 挂载页面并断言渲染/交互
    └── fixtures/fake-docker.mjs
```

## 加载态示意

![首次加载骨架屏](https://raw.githubusercontent.com/mqnu00/file-manager/master/plugins/docker/docs/loading.png)

## License

MIT
