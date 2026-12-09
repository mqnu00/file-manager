import { build } from 'esbuild';
import { rm, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const outdir = path.join(root, 'dist');

await mkdir(outdir, { recursive: true });

/**
 * 前端插件必须打成**单个自包含的 ES 模块**：
 * 主应用以 `import('/plugins-assets/<name>/dist/frontend.js')` 动态加载，
 * 浏览器侧没有打包器的模块解析，任何裸导入（vue / element-plus）都会 404。
 * 因此这里把 src/frontend.ts 的全部相对依赖内联，且源码中不得 import 任何第三方运行时包
 * （Vue / Element Plus 一律从 install(ctx) 的 ctx 上取）。
 */
const result = await build({
  entryPoints: [path.join(root, 'src/frontend.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2020'],
  outfile: path.join(outdir, 'frontend.js'),
  legalComments: 'none',
  // 产物直接由浏览器加载，压缩掉空白（约 104KB → 60KB）
  minify: true,
  logLevel: 'info',
  metafile: true,
});

const out = result.metafile.outputs[path.relative(process.cwd(), path.join(outdir, 'frontend.js'))];
if (out && out.imports.length > 0) {
  const external = out.imports.filter((i) => i.external);
  if (external.length > 0) {
    console.error('[build] 前端产物含外部依赖，浏览器无法解析：', external.map((i) => i.path));
    process.exit(1);
  }
}

// 防止历史产物残留干扰（tsc 只产出后端文件，这里兜底清理同名旧文件）
await rm(path.join(outdir, 'frontend.d.ts'), { force: true });

console.log('[build] dist/frontend.js 打包完成');
