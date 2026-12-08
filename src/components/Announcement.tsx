import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { announcementQuery } from "@/lib/announcement-query";
import { claimAnnouncement, visibleAnnouncement } from "@/lib/announcement";

export function Announcement() {
  const { data } = useQuery(announcementQuery);
  const text = visibleAnnouncement(data);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!text) { setOpen(false); return; }
    if (claimAnnouncement(text)) setOpen(true);
  }, [text]);
  return <>
    <Button variant="ghost" size="icon" className="ml-1 h-8 w-8 shrink-0 sm:ml-6 sm:h-9 sm:w-9" aria-label="查看公告" title="公告" onClick={() => setOpen(true)}><Bell className="h-4 w-4" /></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>公告</DialogTitle></DialogHeader>
        <div className="max-h-[65dvh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-7">{text || "暂无公告"}</div>
      </DialogContent>
    </Dialog>
  </>;
}