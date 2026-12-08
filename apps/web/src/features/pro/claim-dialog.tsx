"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Text = { claimAskTitle: string; claimAsk: (amount: string, memo: string) => string; claimAskYes: string; claimAskNo: string };

// Hỏi lại trước khi báo "Tôi đã chuyển khoản" (08/12/2026): chỉ "Đã chuyển xong" mới gọi API claim. Hộp của Radix nên
// có sẵn bẫy focus, Esc và bấm nền để đóng; nút phụ cũng chỉ đóng hộp.
export function ClaimDialog({ open, amount, memo, text, onConfirm, onClose }: { open: boolean; amount: string; memo: string; text: Text; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-subhead text-foreground">{text.claimAskTitle}</DialogTitle>
          <DialogDescription className="mt-2 text-desc text-pretty text-muted-foreground">{text.claimAsk(amount, memo)}</DialogDescription>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
          <DialogClose asChild>
            <Button type="button" variant="secondary" className="h-11 md:h-10">
              {text.claimAskNo}
            </Button>
          </DialogClose>
          <Button type="button" className="h-11 md:h-10" onClick={onConfirm}>
            {text.claimAskYes}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
