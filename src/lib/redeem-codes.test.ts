// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { archiveUsedCodes } from "./code-archive";

const uid = "00000000-0000-0000-0000-000000000001";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, credits numeric);
    CREATE TABLE public.redeem_codes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text UNIQUE, credits numeric, used_by uuid, used_at timestamptz, created_at timestamptz DEFAULT now(), batch_id uuid);
    CREATE FUNCTION public.add_credits(_user uuid, _amount numeric) RETURNS void LANGUAGE sql AS $$ UPDATE public.profiles SET credits=credits+_amount WHERE id=_user $$;`);
  await db.exec(readFileSync(new URL("./redeem-codes.sql", import.meta.url), "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });

async function reset() {
  await db.exec(`TRUNCATE public.profiles, public.redeem_codes; INSERT INTO public.profiles VALUES ('${uid}', 10);`);
}
async function code(value: string, credits = 100) {
  await db.query("INSERT INTO public.redeem_codes(code,credits) VALUES ($1,$2)", [value, credits]);
}
describe("atomic card redemption", () => {
  it("credits 100 once and saves the exact 10 → 110 receipt", async () => {
    await reset(); await code("SZ-ONE");
    const returned = await db.query<{ redeem_code: { credits: number; balance_before: number; balance_after: number } }>("SELECT public.redeem_code(' sz-one ')");
    expect(returned.rows[0]?.redeem_code).toEqual({ credits: 100, balance_before: 10, balance_after: 110 });
    const result = await db.query("SELECT balance_before::text, balance_after::text, used_by, credited_at IS NOT NULL AS credited FROM public.redeem_codes");
    expect(result.rows[0]).toEqual({ balance_before: "10", balance_after: "110", used_by: uid, credited: true });
    await expect(db.query("SELECT public.redeem_code('SZ-ONE')")).rejects.toThrow("卡密已被使用");
    expect((await db.query("SELECT credits::text FROM public.profiles")).rows[0]).toEqual({ credits: "110" });
  });
  it("redeems every card in a batch and rejects concurrent repeat requests", async () => {
    await reset(); for (let i = 0; i < 10; i++) await code(`SZ-BATCH-${i}`);
    const results = await Promise.allSettled([db.query("SELECT public.redeem_code('SZ-BATCH-0')"), db.query("SELECT public.redeem_code('SZ-BATCH-0')")]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    for (let i = 1; i < 10; i++) await db.query("SELECT public.redeem_code($1)", [`SZ-BATCH-${i}`]);
    expect((await db.query("SELECT count(*)::int AS receipts FROM public.redeem_codes WHERE credited_at IS NOT NULL AND balance_after-balance_before=100")).rows[0]).toEqual({ receipts: 10 });
    expect((await db.query("SELECT credits::text FROM public.profiles")).rows[0]).toEqual({ credits: "1010" });
  });
  it("leaves the card unused if the account is missing", async () => {
    await reset(); await code("SZ-MISSING"); await db.exec("TRUNCATE public.profiles");
    await expect(db.query("SELECT public.redeem_code('SZ-MISSING')")).rejects.toThrow("账户异常");
    expect((await db.query("SELECT used_by, credited_at FROM public.redeem_codes")).rows[0]).toEqual({ used_by: null, credited_at: null });
  });
  it("rolls back both credit and card use when the credit operation delivers a wrong amount", async () => {
    await reset(); await code("SZ-FAIL");
    await db.exec("CREATE OR REPLACE FUNCTION public.add_credits(_user uuid,_amount numeric) RETURNS void LANGUAGE sql AS $$ UPDATE public.profiles SET credits=credits+1 WHERE id=_user $$");
    await expect(db.query("SELECT public.redeem_code('SZ-FAIL')")).rejects.toThrow("积分到账失败");
    expect((await db.query("SELECT credits::text FROM public.profiles")).rows[0]).toEqual({ credits: "10" });
    expect((await db.query("SELECT used_by FROM public.redeem_codes")).rows[0]).toEqual({ used_by: null });
  });
});

it("archives only used cards of the selected batch without removing records", async () => {
  const rows = [
    { id: "1", batch_id: "batch-a", used_by: uid, used_at: "now", archived_at: null },
    { id: "2", batch_id: "batch-a", used_by: null, used_at: null, archived_at: null },
    { id: "3", batch_id: "batch-b", used_by: uid, used_at: "now", archived_at: null },
  ];
  const filters: Array<(r: typeof rows[number]) => boolean> = [];
  let patch: { archived_at: string };
  const q = {
    update: (p: typeof patch) => { patch = p; return q; },
    not: (k: string) => { filters.push(r => r[k as keyof typeof r] !== null); return q; },
    is: (k: string) => { filters.push(r => r[k as keyof typeof r] === null); return q; },
    eq: (k: string, v: string) => { filters.push(r => r[k as keyof typeof r] === v); return q; },
    select: async () => { const selected = rows.filter(r => filters.every(f => f(r))); selected.forEach(r => Object.assign(r, patch)); return { data: selected, error: null }; },
  };
  expect(await archiveUsedCodes({ from: () => q }, { batchId: "batch-a" })).toEqual({ archived: 1 });
  expect(rows).toHaveLength(3);
  expect(rows[0]?.archived_at).toBeTruthy();
  expect(rows[1]?.archived_at).toBeNull();
  expect(rows[2]?.archived_at).toBeNull();
});