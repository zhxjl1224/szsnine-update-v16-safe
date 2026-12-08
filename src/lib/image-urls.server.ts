/** Display URLs for stored generated images: OBS public links when configured, else 1-hour signed links. */
export async function imageResultUrls(paths: string[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (!paths.length) return urls;
  const obs = await import("./obs-storage.server");
  if (obs.obsEnabled()) {
    for (const p of paths) urls.set(p, obs.obsPublicUrl(obs.obsKey("image-results", p)));
    return urls;
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage.from("image-results").createSignedUrls(paths, 3600);
  for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  return urls;
}
