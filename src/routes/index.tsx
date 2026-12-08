import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    throw redirect({ to: data.session ? "/create" : "/auth", replace: true });
  },
  head: () => ({
    meta: [
      { title: "Szsnine · AI 视频生成" },
      { name: "description", content: "输入一句话或上传图片，几分钟生成高清 AI 视频。卡密充值，按条计费。" },
      { property: "og:title", content: "Szsnine · AI 视频生成" },
      { property: "og:description", content: "输入一句话或上传图片，几分钟生成高清 AI 视频。" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => null,
});
