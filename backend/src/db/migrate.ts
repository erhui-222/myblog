import bcrypt from "bcryptjs";
import db from "./index";

/**
 * 数据库初始化脚本（npm run init:db）
 * 建表已在 db/index.ts 中完成（幂等），这里负责写入种子管理员账号。
 */
const count = db.prepare("SELECT COUNT(*) AS n FROM admins").get() as {
  n: number;
};

if (count.n > 0) {
  console.log("管理员账号已存在，跳过初始化。");
  process.exit(0);
}

// 延迟读取 env，避免 dotenv 未加载完成
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { env } = require("../config/env");

const hash = bcrypt.hashSync(env.adminPass, 10);
db.prepare(
  "INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)"
).run(env.adminUser, hash, new Date().toISOString());

console.log(`种子管理员创建成功：用户名 ${env.adminUser}`);
