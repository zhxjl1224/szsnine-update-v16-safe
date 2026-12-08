import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getImageDownloadAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ url: z.string().url().max(8192), name: z.string().min(1).max(300) }).parse(data))
  .handler(async ({ data, context }) => {
    const { createImageDownloadTicket } = await import("./image-download.server");
    return createImageDownloadTicket(context, data);
  });