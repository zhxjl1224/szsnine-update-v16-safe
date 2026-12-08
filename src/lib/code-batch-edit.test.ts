// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
import { planBatchEdit } from "./code-price";
let db: PGlite;
const batch = "00000000-0000-0000-0000-000000000001";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE public.redeem_codes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text UNIQUE,credits numeric,price_yuan numeric,used_by uuid,created_at timestamptz DEFAULT now(),batch_id uuid);
    INSERT INTO public.redeem_codes(code,credits,price_yuan,used_by,batch_id) VALUES ('USED',100,10,'${batch}','${batch}'),('UNUSED',100,10,null,'${batch}'),('OTHER',100,10,null,'00000000-0000-0000-0000-000000000002');`);
  await db.exec(readFileSync(new URL("./code-batch-edit.sql", import.meta.url), "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });
it("adds within the same batch, updates price and only unused credits, leaving other batches unchanged", async () => {
  await db.query("SELECT admin_edit_code_batch($1,4,15,200)", [batch]);
  expect((await db.query("SELECT code,credits::text,price_yuan::text FROM redeem_codes WHERE code IN ('USED','UNUSED','OTHER') ORDER BY code")).rows).toEqual([
    { code: "OTHER", credits: "100", price_yuan: "10" },
    { code: "UNUSED", credits: "200", price_yuan: "15" },
    { code: "USED", credits: "100", price_yuan: "15" },
  ]);
  expect((await db.query("SELECT count(*)::int AS n FROM redeem_codes WHERE batch_id=$1", [batch])).rows[0]).toEqual({ n: 4 });
});
it("requires exact deletion confirmation and rolls back on stale requests", async () => {
  await expect(db.query("SELECT admin_edit_code_batch($1,2,20,300)", [batch])).rejects.toThrow("状态已变化");
  expect((await db.query("SELECT price_yuan::text FROM redeem_codes WHERE code='USED'")).rows[0]).toEqual({ price_yuan: "15" });
  const rows = (await db.query<{ id: string; code: string; used_by: string | null; created_at: string; credits: number; price_yuan: number }>("SELECT id,code,used_by,created_at::text,credits,price_yuan FROM redeem_codes WHERE batch_id=$1", [batch])).rows;
  const plan = planBatchEdit(rows, 2);
  await db.query("SELECT admin_edit_code_batch($1,2,20,300,$2::uuid[])", [batch, plan.removed.map(r => r.id)]);
  expect((await db.query("SELECT count(*)::int AS n FROM redeem_codes WHERE batch_id=$1", [batch])).rows[0]).toEqual({ n: 2 });
  expect((await db.query("SELECT credits::text FROM redeem_codes WHERE code='USED'")).rows[0]).toEqual({ credits: "100" });
});
it("refuses reducing below redeemed cards", async () => {
  await db.query("UPDATE redeem_codes SET used_by=$1 WHERE batch_id=$1", [batch]);
  await expect(db.query("SELECT admin_edit_code_batch($1,1,10,100)", [batch])).rejects.toThrow("不能少于已兑换");
});
it("does not grant batch edits to normal accounts", async () => {
  expect((await db.query("SELECT has_function_privilege('authenticated','admin_edit_code_batch(uuid,integer,numeric,numeric,uuid[])','EXECUTE') AS allowed")).rows[0]).toEqual({ allowed: false });
});