import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "../db/index";
import { env } from "../config/env";
import { HttpError } from "../utils/httpError";

export function login(username: string, password: string) {
  const row = db
    .prepare("SELECT id, username, password_hash FROM admins WHERE username = ?")
    .get(username) as
    | { id: number; username: string; password_hash: string }
    | undefined;

  if (!row) throw new HttpError(400, "账号或密码错误");
  const matched = bcrypt.compareSync(password, row.password_hash);
  if (!matched) throw new HttpError(400, "账号或密码错误");

  const token = jwt.sign(
    { id: row.id, username: row.username },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn } as jwt.SignOptions
  );
  return { token, username: row.username };
}
