import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiKeysPanel } from "@/components/ApiKeysPanel";

export const Route = createFileRoute("/_authenticated/api-docs")({
  head: () => ({
    meta: [
      { title: "API 接入 · Szsnine" },
      { name: "description", content: "通过 Szsnine API 在你的网站或程序中生成 AI 视频和图片，按账号积分计费。" },
      { property: "og:title", content: "开发者接口文档 · Szsnine" },
      { property: "og:description", content: "Szsnine 视频与图片生成 API 使用说明。" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ApiDocs,
});

function buildDoc(base: string) {
  const api = `${base}/api/public/v1`;
  return `Szsnine 视频与图片生成接口说明

一、准备
1. 密钥：在 Szsnine 网站「API 接入」页面生成，形如 szs_xxxx。
2. 每个请求都要在请求头加上：Authorization: Bearer 你的密钥
3. 接口地址前缀：${api}
4. 请求和返回都是 JSON 格式，提交时请求头加 Content-Type: application/json
5. 扣积分和失败退积分规则与网页一致；作品只保留 48 小时，请及时下载。
6. 出错时返回 {"error":{"message":"原因"}}。密钥无效返回 401，积分不足返回 402。

二、查看可用模型和价格
请求：GET ${api}/models
返回所有视频和图片模型、可选参数和价格（积分）。视频价格按 prices[清晰度][时长] 查询。

三、查询余额
请求：GET ${api}/balance
返回示例：{"credits": 120.5}

四、提交视频任务
请求：POST ${api}/videos
请求内容示例：
{"channel":"A","model":"模型ID","prompt":"海边日落，镜头缓慢推进","duration":5,"resolution":"720p","ratio":"16:9","images":[]}
参数说明：
- channel：渠道（A/B/C/D），从 /models 获取
- model：模型ID，从 /models 获取
- prompt：画面描述
- duration：时长（秒）
- resolution：清晰度
- ratio：画面比例
- images：可选，参考图 https 链接列表（PNG/JPG/WebP；体积、分辨率等限制以所选模型返回的规则为准）
返回示例：{"id":"任务ID","status":"submitting"}

五、查询视频进度
请求：GET ${api}/videos/任务ID
建议每 15–30 秒查询一次。status 依次为 submitting / queued / processing / completed / failed。
完成后 video_url 是 30 分钟有效的下载地址，过期重新查询即可获得新地址。失败会自动退回积分（refunded 为 true）。
返回示例：{"id":"任务ID","status":"completed","progress":100,"cost":30,"refunded":false,"video_url":"下载地址"}

六、生成图片
请求：POST ${api}/images
请求内容示例：
{"model":"模型ID","prompt":"一只橘猫","ratio":"1:1","resolution":"1K","n":1}
参数说明：model 模型ID；prompt 画面描述；ratio 比例；resolution 清晰度；n 张数（1–4）；images 可选参考图链接。
会等待生成完成后直接返回（通常几十秒），图片链接 1 小时有效。
返回示例：{"id":"任务ID","status":"completed","cost":3,"images":["图片地址"]}

七、重新获取图片
请求：GET ${api}/images/任务ID
返回图片任务信息和新的图片链接。
`;
}

function ApiDocs() {
  const [base, setBase] = useState("https://你的网站域名");
  useEffect(() => setBase(window.location.origin), []);
  const doc = buildDoc(base);
  return <main className="studio-workspace mx-auto w-full min-w-0 max-w-3xl space-y-8 px-4 pt-5 pb-10 sm:pl-5 sm:pr-8 lg:pt-7">
    <h1 className="text-3xl font-semibold">API 接入</h1>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">我的密钥</h2>
      <p className="text-sm text-muted-foreground">在你自己的网站或程序里调用 Szsnine 生成视频和图片，消耗本账号积分，价格与网页一致。密钥会一直显示在这里，随时可以复制；泄露了请删除后重新生成。</p>
      <ApiKeysPanel />
    </section>
    <section className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:justify-between">
        <h2 className="min-w-0 text-xl font-semibold">接口文档</h2>
        <Button variant="action" size="sm" className="shrink-0" onClick={() => { void navigator.clipboard.writeText(doc); toast.success("文档已复制，可直接发给开发者"); }}><Copy className="h-4 w-4" />一键复制全部文档</Button>
      </div>
      <div className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg border border-border bg-card/60 p-4 text-sm leading-7">{doc}</div>
    </section>
  </main>;
}
