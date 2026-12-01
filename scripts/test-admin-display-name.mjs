import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: ":memory:" }) });
after(() => db.$disconnect());
await db.$executeRaw`CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY, "username" TEXT NOT NULL, "displayName" TEXT, "role" TEXT NOT NULL
)`;
await db.$executeRaw`INSERT INTO "User" VALUES ('target', 'account', '原名稱', 'USER')`;

let role = "ADMIN";
mock.module(new URL("../src/lib/auth.ts", import.meta.url).href, {
  namedExports: { getSession: async () => role ? { role } : null },
});
mock.module(new URL("../src/lib/db.ts", import.meta.url).href, {
  namedExports: { prisma: db },
});

const { PATCH } = await import("../src/app/api/admin/users/[id]/display-name/route.ts");
function rename(displayName, { id = "target", origin = "https://oj.example" } = {}) {
  return PATCH(new Request(`https://oj.example/api/admin/users/${id}/display-name`, {
    method: "PATCH",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ displayName }),
  }), { params: Promise.resolve({ id }) });
}
const user = () => db.user.findUniqueOrThrow({
  where: { id: "target" }, select: { username: true, displayName: true, role: true },
});

test("only an admin on the same origin can change a display name", async () => {
  for (const unauthorized of [null, "USER", "VERIFIER"]) {
    role = unauthorized;
    assert.equal((await rename("拒絕")).status, 403);
  }
  role = "ADMIN";
  assert.equal((await rename("拒絕", { origin: "https://other.example" })).status, 403);
  assert.equal((await user()).displayName, "原名稱");
});

test("renaming validates the request and can clear the display name without changing the account", async () => {
  assert.equal((await rename("字".repeat(31))).status, 400);
  assert.equal((await rename(undefined)).status, 400);
  assert.equal((await rename("新名稱", { id: "missing" })).status, 404);
  assert.equal((await rename(" 新名稱 ")).status, 200);
  assert.deepEqual(await user(), { username: "account", displayName: "新名稱", role: "USER" });
  assert.equal((await rename("   ")).status, 200);
  assert.equal((await user()).displayName, null);
});
