import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useEffect, useState } from "react";

export function CanvasGuide() {
  const [open, setOpen] = useState(false);
  useEffect(() => { document.documentElement.classList.toggle("canvas-works-open", open); return () => document.documentElement.classList.remove("canvas-works-open"); }, [open]);
  return <>
    <Button variant="ghost" className="canvas-tool h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal" onClick={() => setOpen(true)}><BookOpen className="h-3.5 w-3.5" />使用指南</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="canvas-pop max-h-[80vh] overflow-y-auto" aria-describedby={undefined}><DialogTitle>无限画布使用指南</DialogTitle>
      <div className="space-y-4 text-sm">
        <section className="space-y-2"><h2 className="font-semibold">手机操作</h2><p>单指拖动空白处移动画布；双指张开放大、合拢缩小，也可双指移动画布。拖动素材本身可移动素材。</p></section>
        <section className="space-y-2"><h2 className="font-semibold">素材与创作</h2><p>顶部「上传」可添加图片、视频或音频。双击空白处可创建图片或视频生成节点。</p><p>从素材右侧加号拖出连线，松手后选择图片生成或视频生成；选择前保留虚线和蓝色端点，选择后建立实线。也可直接连到已有生成节点，悬停连线后点击剪刀可断开引用。</p><p>双击素材名称可改名；描述中输入 @ 可引用素材。一键整理可排列节点，生成历史可查看和复用作品。</p></section>
        <section className="space-y-2"><h2 className="font-semibold">电脑快捷操作</h2><dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2"><dt>Ctrl / ⌘ + Z</dt><dd>撤回</dd><dt>Ctrl / ⌘ + C、V</dt><dd>复制选中节点、粘贴副本</dd><dt>Ctrl / ⌘ + D</dt><dd>创建选中节点的副本</dd><dt>Delete / Backspace</dt><dd>删除选中节点</dd><dt>Shift + 拖动 / 鼠标中键</dt><dd>移动画布</dd><dt>滚轮</dt><dd>移动画布；Shift + 滚轮横向移动</dd><dt>Ctrl / ⌘ + 滚轮</dt><dd>缩放画布</dd><dt>拖动空白处</dt><dd>框选多个节点</dd><dt>Esc</dt><dd>取消待确认连线和菜单</dd></dl></section>
      </div>
    </DialogContent></Dialog>
  </>;
}