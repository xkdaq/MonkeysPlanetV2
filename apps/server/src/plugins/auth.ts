import type { FastifyReply, FastifyRequest } from 'fastify';
import { fail } from '../utils/response.js';

export interface AdminJwtPayload {
  sub: number;
  username: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AdminJwtPayload;
    user: AdminJwtPayload;
  }
}

export async function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    reply.code(401).send(fail('登录已失效，请重新登录', 401));
  }
}
