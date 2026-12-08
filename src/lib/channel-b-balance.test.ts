// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { baseCost, userPrice, type QoraModel } from "./pricing";

const uid = "00000000-0000-4000-8000-000000000001";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
    CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY, credits numeric);
    CREATE TABLE public.generations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, cost numeric, api_source text,
      refunded boolean NOT NULL DEFAULT false, status text, error text, updated_at timestamptz DEFAULT now());
    CREATE FUNCTION public.add_credits(_user uuid, _amount numeric) RETURNS void LANGUAGE sql AS $$ UPDATE public.profiles SET credits=credits+_amount WHERE id=_user $$;`);
  const refundMigration = readFileSync(new URL("../../drizzle/migrations/0002_video_api_sources.sql", import.meta.url), "utf8");
  await db.exec(refundMigration.slice(refundMigration.indexOf("CREATE OR REPLACE FUNCTION")));
  await db.exec(readFileSync(new URL("../../drizzle/migrations/0031_channel_b_manual_balance.sql", import.meta.url), "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec(`TRUNCATE public.generations, public.channel_b_balance_entries, public.profiles;
    UPDATE public.channel_b_balances SET balance = NULL, revision = 0;
    INSERT INTO public.profiles VALUES ('${uid}', 100);`);
});
async function set(value: number, revision = 0) { return db.query("SELECT public.set_channel_b_balance($1,$2)", [value, revision]); }
async function balance() { return (await db.query<{ balance: string | null }>("SELECT balance::text FROM public.channel_b_balances")).rows[0]?.balance; }
async function task(amount: number, source = "B", id = crypto.randomUUID()) {
  await db.query("INSERT INTO public.generations(id,user_id,cost,api_source,channel_b_upstream_cost,status) VALUES ($1,$2,60,$3,$4,'submitting')", [id, uid, source, amount]); return id;
}
const model: QoraModel = { id: "B", source: "B", name: "B", available: true, billing: "generation", prices_credits: { "720p": 12 }, site_prices: { "720p": 99 }, resolutions: ["720p"], ratios: ["16:9"], durations: [5,30], modes: ["text"] };
describe("channel B upstream balance", () => {
  it("deducts 12 upstream credits once per task, not the 99 site selling credits", async () => {
    await set(200);
    expect(userPrice(model, "720p", 30, 2)).toBe(99);
    const amount = baseCost(model, "720p", 30); expect(amount).toBe(12);
    await task(amount ?? -1); expect(await balance()).toBe("188");
  });
  it("deducts a raw 1.2 credit per-second rate × 5 seconds = 6", async () => {
    await set(100); const amount = baseCost({ ...model, billing: "second", prices_credits: { "720p": 1.2 } }, "720p", 5);
    expect(amount).toBe(6); await task(amount ?? -1); expect(await balance()).toBe("94");
  });
  it("counts concurrent distinct submissions without lost debits", async () => {
    await set(200); await Promise.all([task(12), task(6), task(12)]); expect(await balance()).toBe("170");
  });
  it("does not debit again for duplicate insertion or repeated polling", async () => {
    await set(200); const id = await task(12);
    await expect(task(12, "B", id)).rejects.toThrow();
    await db.query("UPDATE public.generations SET status='processing' WHERE id=$1", [id]);
    expect(await balance()).toBe("188");
  });
  it("refunds confirmed failures once together with site credits", async () => {
    await set(200); const id = await task(12);
    await Promise.all([db.query("SELECT public.refund_generation($1,'失败')", [id]), db.query("SELECT public.refund_generation($1,'失败')", [id])]);
    expect(await balance()).toBe("200");
    expect((await db.query("SELECT credits::text FROM public.profiles")).rows[0]).toEqual({ credits: "160" });
  });
  it("does not refund unknown or failed-but-unrefunded upstream tasks", async () => {
    await set(200); const id = await task(12);
    await db.query("UPDATE public.generations SET status='delivery_blocked' WHERE id=$1", [id]);
    expect(await balance()).toBe("188");
  });
  it("leaves A, C, D and their refunds out of B accounting", async () => {
    await set(200); for (const source of ["A", "C", "D"]) { const id = await task(12, source); await db.query("SELECT public.refund_generation($1,'失败')", [id]); }
    expect(await balance()).toBe("200");
    expect((await db.query("SELECT count(*)::int AS n FROM public.channel_b_balance_entries")).rows[0]).toEqual({ n: 0 });
  });
  it("does not retroactively refund tasks created before initialization", async () => {
    const id = await task(12); expect(await balance()).toBeNull(); await set(200);
    await db.query("SELECT public.refund_generation($1,'失败')", [id]); expect(await balance()).toBe("200");
  });
  it("refuses a stale manual overwrite after a task debit", async () => {
    await set(200); await task(12); await expect(set(300, 1)).rejects.toThrow("余额已变化"); expect(await balance()).toBe("188");
    await set(300, 2); expect(await balance()).toBe("300");
  });
  it("lets only one concurrent manual replacement of the same revision win", async () => {
    const r = await Promise.allSettled([set(200), set(300)]); expect(r.filter(x => x.status === "fulfilled")).toHaveLength(1);
    expect(await balance()).toBe("200");
  });
  it("rolls back the B refund if the site credit refund fails", async () => {
    await set(200); const id = await task(12);
    await db.exec("CREATE FUNCTION public.reject_profile_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'write failed'; END $$; CREATE TRIGGER reject_update BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.reject_profile_update();");
    try {
      await expect(db.query("SELECT public.refund_generation($1,'失败')", [id])).rejects.toThrow("write failed"); expect(await balance()).toBe("188");
      expect((await db.query("SELECT refunded FROM public.generations WHERE id=$1", [id])).rows[0]).toEqual({ refunded: false });
    } finally { await db.exec("DROP TRIGGER reject_update ON public.profiles; DROP FUNCTION public.reject_profile_update();"); }
  });
  it("keeps debit receipts after task retention cleanup", async () => {
    await set(200); const id = await task(12); await db.query("DELETE FROM public.generations WHERE id=$1", [id]);
    expect((await db.query("SELECT amount::text FROM public.channel_b_balance_entries WHERE generation_id=$1", [id])).rows[0]).toEqual({ amount: "12" }); expect(await balance()).toBe("188");
  });
  it("denies ordinary users reads and direct balance replacement", async () => {
    await set(200); await db.exec("SET ROLE authenticated");
    try {
      expect((await db.query("SELECT * FROM public.channel_b_balances")).rows).toHaveLength(0);
      await expect(set(300, 1)).rejects.toThrow("permission denied");
      await expect(db.exec("UPDATE public.channel_b_balances SET balance=300")).rejects.toThrow("permission denied");
    } finally { await db.exec("RESET ROLE"); }
    expect(await balance()).toBe("200");
  });
  it.each([-1, Infinity, NaN, 1.1234567])("rejects invalid manual balance %s", async (n) => {
    await expect(set(n)).rejects.toThrow(); expect(await balance()).toBeNull();
  });
});