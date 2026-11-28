import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { HttpError } from "../utils/httpError";

export interface AuthPayload {
  id: number;
  username: string;
}

export function auth(req: Request, _res: Response, next: NextFunction) {
  const payload = extractToken(req);
  if (!payload) return next(new HttpError(401, "未登录或登录已过期"));
  (req as Request & { user?: AuthPayload }).user = payload;
  next();
}

/** 可选鉴权：带 token 则解析挂载 user，无 token 直接放行 */
export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const payload = extractToken(req);
  if (payload) (req as Request & { user?: AuthPayload }).user = payload;
  next();
}

function extractToken(req: Request): AuthPayload | null {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  try {
    return jwt.verify(header.slice(7), env.jwtSecret) as AuthPayload;
  } catch {
    return null;
  }
}
