import express, { Request, Response } from 'express';
import fs from 'fs';
import * as fileService from '../services/fileService';
import * as fileIO from '../services/fileIO';
import {
  RenameRequest,
  DeleteRequest,
  BatchDeleteRequest,
  CreateFileRequest,
} from '../types';
import { asyncHandler } from '../middleware/asyncHandler';
import { safePath, calculateDirSize } from '../utils/safePath';
import { AppError } from '../utils/AppError';
import { log } from '../utils/logger';
import {
  findFolderCover,
  getThumbnail,
  normalizeThumbnailSize,
} from '../services/thumbnailService';

const router = express.Router();

/**
 * 获取文件列表
 */
router.get(
  '/',
  asyncHandler((req: Request, res: Response) => {
    const { path } = req.query;
    const queryPath = typeof path === 'string' ? path : undefined;
    const result = fileService.getFileList(queryPath);
    res.json(result);
  })
);

/**
 * 移动文件（使用 SSE 发送进度）
 */
router.post('/move', (req: Request, res: Response) => {
  const { fromPath, toPath } = req.body;

  try {
    if (!fromPath || !toPath) {
      return res.status(400).json({ message: '缺少必要参数' });
    }

    fileService.moveFile(fromPath, toPath, res);
  } catch (e) {
    const errMsg = e instanceof Error ? e.message : '移动失败'
    log('ERROR', 'move', `${fromPath} → ${toPath}: ${errMsg}`)
    res.status(500).json({ message: errMsg });
  }
});

/**
 * 计算文件夹大小
 */
router.get(
  '/dirsize',
  asyncHandler(async (req: Request, res: Response) => {
    const { path: dirPath } = req.query as { path?: string };

    if (!dirPath) {
      return res.status(400).json({ message: '缺少文件夹路径' });
    }

    const fullPath = safePath(dirPath);

    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isDirectory()) {
      throw new AppError('文件夹不存在');
    }

    const size = await calculateDirSize(fullPath);
    res.json({ size });
  })
);

/**
 * 读取文件二进制（纯透传，不做文本/二进制判断，应用自行决定内容类型与大小）
 * 省略 offset/length = 整文件读取（截断到 IO_LIMIT，size 返回真实文件大小）；
 * 传 offset/length = 分页读取（hex 查看器）
 */
router.get(
  '/read',
  asyncHandler((req: Request, res: Response) => {
    const userPath = typeof req.query.path === 'string' ? req.query.path : undefined;
    if (!userPath) throw new AppError('缺少 path 参数', 400);

    const fullPath = safePath(userPath);
    if (!fs.existsSync(fullPath)) throw new AppError('文件不存在', 404);
    if (fs.statSync(fullPath).isDirectory()) throw new AppError('不能打开文件夹', 400);
    const size = fs.statSync(fullPath).size;

    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
    if (!Number.isInteger(offset) || offset < 0) throw new AppError('offset 非法', 400);

    let length: number;
    if (req.query.length === undefined) {
      length = Math.min(Math.max(size - offset, 0), fileIO.IO_LIMIT);
    } else {
      length = Number(req.query.length);
      if (!Number.isInteger(length) || length <= 0 || length > fileIO.IO_LIMIT) {
        throw new AppError(`length 非法（1-${fileIO.IO_LIMIT}）`, 400);
      }
    }

    // 无读权限时自动以 sudo 提权读取
    const data = fileService.readFileBytes(fullPath, offset, length);
    res.json({ offset, length: data.length, size, data: data.toString('base64') });
  })
);

/**
 * 写回文件二进制（纯透传）
 * 省略 offset = 整文件覆盖（允许空内容清空文件）；传 offset = 定位写入（hex 编辑器保存）
 */
router.post(
  '/write',
  asyncHandler((req: Request, res: Response) => {
    const { path: userPath, data, offset } = req.body as {
      path?: unknown;
      data?: unknown;
      offset?: unknown;
    };
    if (typeof userPath !== 'string' || typeof data !== 'string') {
      throw new AppError('缺少 path 或 data 参数', 400);
    }
    const buf = Buffer.from(data, 'base64');
    if (buf.length > fileIO.IO_LIMIT) throw new AppError('单次写入过大', 400);

    const fullPath = safePath(userPath);
    if (!fs.existsSync(fullPath)) throw new AppError('文件不存在', 404);
    if (fs.statSync(fullPath).isDirectory()) throw new AppError('不能写入文件夹', 400);

    if (offset === undefined) {
      // 整文件覆盖（允许空内容清空文件）；无写权限时自动以 sudo 提权
      fileService.writeFileContent(fullPath, buf);
    } else {
      if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0) {
        throw new AppError('offset 非法', 400);
      }
      if (buf.length === 0) throw new AppError('定位写入 data 不能为空', 400);
      fileIO.writeRangeAt(fullPath, offset, buf);
    }
    log('INFO', 'write', `write 成功 ${userPath}${offset === undefined ? '' : ` @${offset}+${buf.length}`}`);
    res.json({ success: true });
  })
);

/**
 * 签发流令牌（绑定绝对路径，30 分钟有效）
 * 供 <video>/<audio>/<iframe> 经 /api/files/stream 使用（无法携带 Bearer header）
 * 传入文件夹时解析为其封面图（按名称自然排序的第一张图片），供网格预览原图使用。
 */
router.post(
  '/token',
  asyncHandler((req: Request, res: Response) => {
    const { path: userPath } = req.body as { path?: unknown };
    if (typeof userPath !== 'string') throw new AppError('缺少 path 参数', 400);

    const fullPath = safePath(userPath);
    if (!fs.existsSync(fullPath)) {
      throw new AppError('文件不存在', 404);
    }
    let targetPath = fullPath;
    if (fs.statSync(fullPath).isDirectory()) {
      const cover = findFolderCover(fullPath);
      if (!cover) throw new AppError('文件夹内没有图片', 404);
      targetPath = cover;
    }
    const token = fileIO.getTokenStore().issue(targetPath);
    res.json({ token, expiresIn: fileIO.STREAM_TTL_MS });
  })
);

/**
 * 缩略图（webp）：目标可以是图片文件，也可以是文件夹（取按名称排序的第一张图片做封面）
 * size 省略为 256，夹在 64–512；路径不存在 → 400，目录内没有图片/无法生成 → 204（前端回退为图标）
 */
router.get(
  '/thumbnail',
  asyncHandler(async (req: Request, res: Response) => {
    const userPath = typeof req.query.path === 'string' ? req.query.path : undefined;
    if (!userPath) throw new AppError('缺少 path 参数', 400);

    const fullPath = safePath(userPath);
    if (!fs.existsSync(fullPath)) throw new AppError('路径不存在', 400);

    const size = normalizeThumbnailSize(req.query.size);
    const result = await getThumbnail(fullPath, size);
    if (!result) {
      // 204：合法请求但没有可用缩略图（非图片、空文件夹、损坏图片）；前端回退为图标
      res.status(204).end();
      return;
    }

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(result.data);
  })
);

/**
 * 下载文件
 *
 * ⚠️ 通配符兜底路由 — 必须保持在所有具体 GET 路由之后
 * 否则 /move 等路由会被通配符捕获
 */
router.get(
  '/download/*',
  asyncHandler((req: Request, res: Response) => {
    const filePath = req.params[0];
    fileService.downloadFile(filePath, res);
  })
);

/**
 * 重命名文件
 */
router.put(
  '/rename',
  asyncHandler((req: Request, res: Response) => {
    const { path: filePath, newName } = req.body as RenameRequest;

    if (!filePath || !newName) {
      return res.status(400).json({ message: '缺少必要参数' });
    }

    fileService.renameFile(filePath, newName);
    res.json({ success: true });
  })
);

/**
 * 批量删除文件/文件夹
 */
router.post(
  '/batch-delete',
  asyncHandler((req: Request, res: Response) => {
    const { paths } = req.body as BatchDeleteRequest;

    if (!paths || !Array.isArray(paths) || paths.length === 0) {
      return res.status(400).json({ message: '缺少文件路径列表' });
    }

    const result = fileService.deleteFiles(paths);
    res.json(result);
  })
);

/**
 * 创建文件（空文件）
 */
router.post(
  '/',
  asyncHandler((req: Request, res: Response) => {
    const { path: parentPath, name } = req.body as CreateFileRequest;

    if (!name) {
      return res.status(400).json({ message: '缺少文件名称' });
    }

    fileService.createFile(parentPath, name);
    res.json({ success: true });
  })
);

/**
 * 删除文件/文件夹
 */
router.delete(
  '/',
  asyncHandler((req: Request, res: Response) => {
    const { path: filePath } = req.query as unknown as DeleteRequest;

    if (!filePath) {
      return res.status(400).json({ message: '缺少文件路径' });
    }

    fileService.deleteFile(filePath);
    res.json({ success: true });
  })
);

export default router;
