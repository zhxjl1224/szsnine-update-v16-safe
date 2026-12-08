import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("installs the complete empty database and grants owner only to the selected account", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
      create table storage.objects(bucket_id text,name text,created_at timestamptz);
      create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1,'/') $$;
    `);
    await db.exec(readFileSync("deploy/00-new-database.sql", "utf8"));
    const owner = "11111111-1111-4111-8111-111111111111";
    const other = "22222222-2222-4222-8222-222222222222";
    await db.exec(`insert into auth.users values
      ('${owner}','owner@example.test','{}'), ('${other}','other@example.test','{}');`);
    expect((await db.query("select * from public.user_roles")).rows).toHaveLength(0);
    await db.exec(readFileSync("deploy/01-owner.sql", "utf8").replaceAll("00000000-0000-0000-0000-000000000000", owner).replace(`if target = '${owner}'`, "if false"));
    expect((await db.query<{ user_id: string }>("select user_id from public.user_roles where role='admin'")).rows).toEqual([{ user_id: owner }]);
    await db.exec(`select set_config('test.uid','${other}',false);
      insert into public.redeem_codes(code,credits) values('SZ-TEST',100);`);
    expect((await db.query<{ result: unknown }>("select public.redeem_code('SZ-TEST') as result")).rows[0]?.result).toEqual({ credits: 100, balance_before: 0, balance_after: 100 });
    expect((await db.query<{ allowed: boolean }>("select has_function_privilege('authenticated','public.charge_credits(uuid,numeric)','execute') as allowed")).rows[0]?.allowed).toBe(false);
    expect((await db.query<{ allowed: boolean }>("select has_function_privilege('authenticated','public.add_credits(uuid,numeric)','execute') as allowed")).rows[0]?.allowed).toBe(false);
  } finally { await db.close(); }
}, 20000);