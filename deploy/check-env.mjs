// Prints names and status ONLY. Never prints key values.
const required = ['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY',
  'VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','VIDEO_ACCESS_SECRET','LOVABLE_CRON_SECRET',
  'QORA_API_KEY','ONIONCREATE_API_KEY','YINGMAN_API_KEY','JUNLI_STUDIO_API_KEY','JUNLI_IMAGE_KEY_1','JUNLI_IMAGE_KEY_2'];
let failed = false;
for (const name of required) {
  const present = Boolean(process.env[name]?.trim());
  console.log(`${name}: ${present ? 'configured' : 'MISSING'}`);
  if (!present) failed = true;
}
if (process.env.SUPABASE_URL !== process.env.VITE_SUPABASE_URL || process.env.SUPABASE_PUBLISHABLE_KEY !== process.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  console.error('Browser and server database settings must match'); failed = true;
}
for (const name of ['VIDEO_ACCESS_SECRET', 'LOVABLE_CRON_SECRET']) {
  if (!/^[a-f0-9]{64}$/i.test(process.env[name] || '')) { console.error(`${name}: generate with openssl rand -hex 32`); failed = true; }
}
if (process.env.VIDEO_ACCESS_SECRET === process.env.LOVABLE_CRON_SECRET) { console.error('Use different signing and cron secrets'); failed = true; }
process.exitCode = failed ? 1 : 0;