import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Enlarged preview of an uploaded reference image, opened by clicking its thumbnail. */
export function ImagePreviewDialog({ image, onClose }: { image: { name: string; preview: string }; onClose: () => void }) {
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent aria-describedby={undefined} className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg p-3 sm:p-4">
      <DialogHeader><DialogTitle className="truncate pr-6">{image.name}</DialogTitle></DialogHeader>
      <div className="flex max-h-[76dvh] w-full items-center justify-center overflow-hidden rounded-md bg-foreground">
        <img src={image.preview} alt={image.name} className="max-h-[76dvh] w-auto max-w-full object-contain" />
      </div>
    </DialogContent>
  </Dialog>;
}
