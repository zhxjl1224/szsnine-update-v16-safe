// Local cron runner. Use node --env-file; never log credentials.
const jobs = new Set(['channel-watch', 'purge-media']);
const job = process.argv[2];
if (!jobs.has(job)) throw new Error('Unknown scheduled job');
const secret = process.env.LOVABLE_CRON_SECRET;
if (!secret) throw new Error('Missing LOVABLE_CRON_SECRET');
const response = await fetch(`http://127.0.0.1:${process.env.PORT || '3000'}/api/public/jobs/${job}`, {
  method: 'POST', headers: { Authorization: `Bearer ${secret}` },
  signal: AbortSignal.timeout(180000),
});
if (!response.ok) throw new Error(`Scheduled job failed: HTTP ${response.status}`);
console.log(`${job}: accepted`);