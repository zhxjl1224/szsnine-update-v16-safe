import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const announcementQuery = queryOptions({
  queryKey: ["announcement"],
  queryFn: async () => {
    const { data, error } = await supabase.from("settings").select("announcement_text,announcement_enabled").eq("id", 1).single();
    if (error) throw error;
    return data;
  },
  refetchInterval: 30000,
});