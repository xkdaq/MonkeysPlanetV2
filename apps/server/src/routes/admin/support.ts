import type { FastifyInstance } from 'fastify';
import type { SupportConfigDTO } from '@mp/shared';
import { inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, pool } from '../../db/index.js';
import { siteConfigs } from '../../db/schema.js';
import { requireAdmin } from '../../plugins/auth.js';
import { ok } from '../../utils/response.js';

const SUPPORT_KEYS = [
  'support_wechat_id',
  'support_qrcode_url',
  'support_official_account',
  'support_email',
  'support_tip',
] as const;

const updateSupportSchema = z.object({
  wechatId: z.string().trim().max(100).default(''),
  qrcodeUrl: z.string().trim().max(500).default(''),
  officialAccount: z.string().trim().max(100).default('猴子考研'),
  email: z.string().trim().max(100).default('monkeys.xu@qq.com'),
  tip: z.string().trim().max(300).default('遇到网盘失效、缺资料或合作咨询，欢迎随时联系客服。'),
});

export async function loadSupportConfig(): Promise<SupportConfigDTO> {
  const rows = await db
    .select()
    .from(siteConfigs)
    .where(inArray(siteConfigs.configKey, [...SUPPORT_KEYS]));

  const map = new Map(rows.map((r) => [r.configKey, r.configValue]));
  return {
    wechatId: map.get('support_wechat_id') ?? '',
    qrcodeUrl: map.get('support_qrcode_url') ?? '',
    officialAccount: map.get('support_official_account') ?? '猴子考研',
    email: map.get('support_email') ?? 'monkeys.xu@qq.com',
    tip:
      map.get('support_tip') ??
      '遇到网盘失效、缺资料或合作咨询，欢迎随时联系客服。',
  };
}

export async function adminSupportRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  app.get('/support', async () => {
    const cfg = await loadSupportConfig();
    return ok(cfg);
  });

  app.put('/support', async (request) => {
    const body = updateSupportSchema.parse(request.body);
    const pairs: Array<[string, string]> = [
      ['support_wechat_id', body.wechatId],
      ['support_qrcode_url', body.qrcodeUrl],
      ['support_official_account', body.officialAccount],
      ['support_email', body.email],
      ['support_tip', body.tip],
    ];

    await Promise.all(
      pairs.map(([k, v]) =>
        pool.execute(
          `INSERT INTO mp_site_config (config_key, config_value, update_time)
           VALUES (?, ?, NOW())
           ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), update_time = NOW()`,
          [k, v],
        ),
      ),
    );

    return ok<SupportConfigDTO>(body, '客服配置已保存');
  });
}
