import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { requireAdmin } from '../../plugins/auth.js';
import { formatShanghaiDate } from '../../utils/date.js';
import { fail, ok } from '../../utils/response.js';

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export async function adminUploadRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  /**
   * POST /api/admin/upload - 封面图上传
   * 沿用 /profile/upload/YYYY/MM/DD/uuid.ext 路径规则，与历史 RuoYi 图片路径完全兼容
   */
  app.post('/upload', async (request, reply) => {
    const file = await request.file();
    if (!file) {
      return reply.code(400).send(fail('请选择要上传的图片文件'));
    }

    const ext = ALLOWED_MIME_TO_EXT[file.mimetype];
    if (!ext) {
      return reply
        .code(400)
        .send(fail('仅支持 JPG / PNG / WEBP / GIF 格式的图片'));
    }

    const buffer = await file.toBuffer();
    const maxBytes = env.MAX_UPLOAD_SIZE_MB * 1024 * 1024;
    if (buffer.byteLength > maxBytes) {
      return reply
        .code(400)
        .send(fail(`图片大小不能超过 ${env.MAX_UPLOAD_SIZE_MB}MB`));
    }

    const dateParts = formatShanghaiDate(new Date()).split('-');
    const relDir = path.join(dateParts[0]!, dateParts[1]!, dateParts[2]!);
    const filename = `${randomUUID().replace(/-/g, '')}${ext}`;
    const targetDir = path.join(env.UPLOAD_DIR_ABS, relDir);

    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(path.join(targetDir, filename), buffer);

    const urlPath = `${env.UPLOAD_PUBLIC_PREFIX_CLEAN}/${dateParts.join('/')}/${filename}`;
    return ok(
      {
        url: urlPath,
        filename,
        size: buffer.byteLength,
      },
      '上传成功',
    );
  });
}
