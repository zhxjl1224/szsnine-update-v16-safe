// New database only. Service key stays inside this server-side installation script.
import { createClient } from '@supabase/supabase-js';
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Missing database server configuration');
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
    headers.set('apikey', key); return fetch(input, { ...init, headers });
  } },
});
const buckets = ['channel-c-references','task-references','image-results','video-cache'];
const { data: existing, error } = await client.storage.listBuckets();
if (error) throw new Error('Cannot inspect storage: check project URL and service key');
for (const id of buckets) {
  const found = existing?.find(b => b.id === id);
  if (found) {
    if (found.public) throw new Error(`${id}: unsafe public bucket; stop and review`);
    console.log(`${id}: private, already exists`); continue;
  }
  const { error: createdError } = await client.storage.createBucket(id, { public: false, ...(id === 'channel-c-references' ? { fileSizeLimit: 20971520 } : {}) });
  if (createdError) throw new Error(`${id}: creation failed; check storage plan and permissions`);
  console.log(`${id}: private bucket created`);
}