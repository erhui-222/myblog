import { Response } from "express";

/** 统一响应格式：{ code, message, data }，code = 0 表示成功 */
export function ok(res: Response, data: unknown = null, message = "ok") {
  return res.status(200).json({ code: 0, message, data });
}

export function fail(
  res: Response,
  status: number,
  message: string,
  code?: number
) {
  return res.status(status).json({ code: code ?? status, message, data: null });
}
