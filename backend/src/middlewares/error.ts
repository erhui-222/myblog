import { Request, Response, NextFunction } from "express";
import { HttpError } from "../utils/httpError";

export function requestLogger(req: Request, _res: Response, next: NextFunction) {
  console.log(`[req] ${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error(`[error] ${req.method} ${req.path}`, err);
  if (err instanceof HttpError) {
    return res
      .status(err.status)
      .json({ code: err.code, message: err.message, data: null });
  }
  return res.status(500).json({ code: 500, message: "服务器内部错误", data: null });
}
