import { gunzipSync } from 'node:zlib';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { env } from '../../config/env.js';

const locationQuerySchema = z.object({
  location: z.string().trim().min(1, '缺少 location 参数').max(120),
});

const FALLBACK_ERROR_JSON = JSON.stringify({
  code: '500',
  msg: '天气服务暂时不可用',
});

async function proxyQWeather(
  app: FastifyInstance,
  reply: FastifyReply,
  upstreamPath: string,
  location: string,
) {
  if (!env.QWEATHER_BASE_URL || !env.QWEATHER_API_KEY) {
    app.log.warn('QWeather proxy called but QWEATHER_BASE_URL / QWEATHER_API_KEY is not configured');
    return reply.type('application/json; charset=utf-8').send(FALLBACK_ERROR_JSON);
  }

  const baseUrl = env.QWEATHER_BASE_URL.replace(/\/+$/, '');
  const url = `${baseUrl}${upstreamPath}?location=${encodeURIComponent(location)}&key=${encodeURIComponent(env.QWEATHER_API_KEY)}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    });

    const buf = Buffer.from(await res.arrayBuffer());
    // 兜底处理：若上游返回未自动解压的 gzip 字节流（魔数 1f 8b），手动解压
    const decoded =
      buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b
        ? gunzipSync(buf).toString('utf8')
        : buf.toString('utf8');

    return reply
      .code(200)
      .type('application/json; charset=utf-8')
      .send(decoded);
  } catch (err) {
    app.log.error({ err, upstreamPath }, 'QWeather proxy request failed');
    return reply
      .code(200)
      .type('application/json; charset=utf-8')
      .send(FALLBACK_ERROR_JSON);
  }
}

/**
 * 兼容已上线 iOS 天气 App（MonkeysWeatherIOS）的 4 个和风天气代理接口：
 * - GET /api/weather/now?location=116.38,39.92
 * - GET /api/weather/7d?location=116.38,39.92
 * - GET /api/weather/24h?location=116.38,39.92
 * - GET /api/weather/city/lookup?location=北京
 * 原样透传和风天气 JSON 响应，与原 Java WeatherProxyController 保持 100% 兼容。
 */
export async function publicWeatherRoutes(app: FastifyInstance): Promise<void> {
  app.get('/now', async (request, reply) => {
    const { location } = locationQuerySchema.parse(request.query);
    return proxyQWeather(app, reply, '/v7/weather/now', location);
  });

  app.get('/7d', async (request, reply) => {
    const { location } = locationQuerySchema.parse(request.query);
    return proxyQWeather(app, reply, '/v7/weather/7d', location);
  });

  app.get('/24h', async (request, reply) => {
    const { location } = locationQuerySchema.parse(request.query);
    return proxyQWeather(app, reply, '/v7/weather/24h', location);
  });

  app.get('/city/lookup', async (request, reply) => {
    const { location } = locationQuerySchema.parse(request.query);
    return proxyQWeather(app, reply, '/geo/v2/city/lookup', location);
  });
}
