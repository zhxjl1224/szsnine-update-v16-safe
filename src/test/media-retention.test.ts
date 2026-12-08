import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("video cache retention", () => {
  it("keeps video copies at 12 and 47 hours and cleans them after 48 hours", async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema storage;
        create table storage.objects (bucket_id text, name text, created_at timestamptz);
      `);
      await db.exec(readFileSync("src/lib/media-retention.sql", "utf8"));
      await db.exec(`
        insert into storage.objects values
          ('video-cache', '12h.mp4', now() - interval '12 hours'),
          ('video-cache', '47h.mp4', now() - interval '47 hours'),
          ('video-cache', '49h.mp4', now() - interval '49 hours'),
          ('image-results', '49h.png', now() - interval '49 hours'),
          ('unrelated', '49h.txt', now() - interval '49 hours');
      `);
      const result = await db.query<{ name: string }>("select name from public.expired_media_objects() order by name");
      expect(result.rows.map((row) => row.name)).toEqual(["49h.mp4", "49h.png"]);
    } finally {
      await db.close();
    }
  });
});