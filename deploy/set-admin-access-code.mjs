// Run from the deployed main app as root. Read the passphrase from stdin.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import bcrypt from "bcryptjs";

const destination = "/etc/online-judge/admin-session.env";
const code = readFileSync(0, "utf8").replace(/\r?\n$/, "");
if (Buffer.byteLength(code) < 20 || Buffer.byteLength(code) > 72 || /[\r\n\0]/.test(code)) {
  console.error("Use a password manager to generate a dedicated code of 20–72 bytes.");
  process.exit(1);
}
const existing = existsSync(destination) ? readFileSync(destination, "utf8") : "";
const key = existing.match(/^OJ_ADMIN_SESSION_SECRET=([a-f0-9]{64})$/m)?.[1] ?? randomBytes(32).toString("hex");
const hash = await bcrypt.hash(code, 12);
const temporary = `${destination}.${randomBytes(8).toString("hex")}`;
writeFileSync(temporary, `OJ_ADMIN_HOST=admin.itousouta.me\nOJ_ADMIN_SESSION_SECRET=${key}\nOJ_ADMIN_ACCESS_HASH=${hash}\n`, { mode: 0o600, flag: "wx" });
renameSync(temporary, destination);
chmodSync(destination, 0o600);
console.log("後台通行碼已設定。重新啟動主站及判題 worker 後生效。");
