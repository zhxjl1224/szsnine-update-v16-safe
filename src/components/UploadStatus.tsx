import { Progress } from "@/components/ui/progress";

export function UploadStatus({ progress }: { progress: number }) {
  return <div role="status" className="w-40 max-w-full space-y-1">
    <div className="flex items-center justify-between text-xs tabular-nums text-muted-foreground"><span>{progress === 100 ? "上传完成" : "上传中"}</span><span>{progress}%</span></div>
    <Progress aria-label="上传进度" aria-valuenow={progress} value={progress} />
  </div>;
}