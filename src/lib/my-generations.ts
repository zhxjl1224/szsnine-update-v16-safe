import { supabase } from "@/integrations/supabase/client";

// Admin-wide reads belong to the admin page, never a personal creation queue.
export async function readMyGenerations(userId: string | undefined) {
  if (!userId) return [];
  const { data, error } = await supabase.from("generations").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data ?? [];
}