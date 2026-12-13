"use client";

import { ExternalLink, Image as ImageIcon, Share2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ApiError, api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { shareImagePath, shareLinkPath, sharePagePath, type ResultShare } from "./result-card";
import { ShareActions } from "./share-actions";
import { ShareDeleteButton } from "./share-delete-button";

const strings = {
  vi: {
    open: "Chia sẻ kết quả",
    openImage: "Tạo ảnh để đăng",
    title: "Chia sẻ kết quả",
    body: "Tạo một trang công khai có kết quả và điểm, kèm ảnh để đăng Threads hay Facebook. Câu trả lời và email của bạn không bao giờ hiện ra.",
    showName: "Hiện tên rút gọn của tôi",
    showNameHint: "Tắt thì thẻ ghi “Một bạn dev”.",
    create: "Tạo link chia sẻ",
    creating: "Đang tạo…",
    preview: "Ảnh sẽ có sau khi tạo link.",
    openPage: "Mở trang",
    imageAlt: "Ảnh thẻ kết quả",
    rateLimited: "Bạn đã tạo nhiều thẻ trong giờ qua. Thử lại sau nhé.",
    failed: "Chưa tạo được link. Thử lại sau.",
    deleted: "Đã xoá thẻ. Link cũ giờ chỉ ghi “Thẻ này đã được chủ nhân xoá”.",
  },
  en: {
    open: "Share result",
    openImage: "Image for posting",
    title: "Share your result",
    body: "Creates a public page with your result and score, plus an image for Threads or Facebook. Your answer and email are never shown.",
    showName: "Show my short name",
    showNameHint: "Off: the card says “A developer”.",
    create: "Create share link",
    creating: "Creating…",
    preview: "The image appears once the link is created.",
    openPage: "Open page",
    imageAlt: "Result card image",
    rateLimited: "You created many cards in the last hour. Try again later.",
    failed: "Couldn't create the link. Try again later.",
    deleted: "Card deleted. The old link now says the owner deleted it.",
  },
};

export type ShareSource = { kind: "ai_grade"; session: string; position: number } | { kind: "level_test"; attempt: string };

// Nút "Chia sẻ kết quả" + hộp thoại (13/12/2026): chọn có hiện tên rút gọn không (mặc định ẩn), tạo thẻ (POST /api/shares,
// API dựng thẻ từ chính kết quả của bạn), rồi chép link (?ref=share) hoặc tải ảnh 1200×630. Khung ảnh giữ sẵn tỉ lệ nên
// hộp thoại không đổi cao khi ảnh về. Đổi lựa chọn tên sau khi tạo thì tạo lại (cùng lựa chọn thì API trả lại thẻ cũ).
// Thẻ đã tạo có nút "Xoá thẻ" (bấm hai lần): xoá xong hộp thoại về bước tạo, link cũ thành trang "đã xoá".
// `trigger="image"`: nơi đã có nút Chia sẻ link riêng (Kiểm tra trình độ), nút này ghi "Tạo ảnh để đăng" cho khỏi trùng.
export function ResultShareDialog({ locale, source, trigger = "share", className }: { locale: Locale; source: ShareSource; trigger?: "share" | "image"; className?: string }) {
  const t = strings[locale];
  const switchId = useId();
  const [showName, setShowName] = useState(false);
  const [share, setShare] = useState<ResultShare | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDeleted, setDeleted] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    setDeleted(false);
    try {
      setShare(await api<ResultShare>("/shares", { method: "POST", body: { ...source, showName } }));
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 429 ? t.rateLimited : t.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className={className}>
          {trigger === "image" ? <ImageIcon /> : <Share2 />}
          {trigger === "image" ? t.openImage : t.open}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.body}</DialogDescription>
        </DialogHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Label htmlFor={switchId} className="text-ui font-semibold text-foreground">
              {t.showName}
            </Label>
            <p className="mt-0.5 text-meta text-muted-foreground">{t.showNameHint}</p>
          </div>
          <Switch
            id={switchId}
            checked={showName}
            disabled={isBusy}
            onCheckedChange={(value) => {
              setShowName(value);
              setShare(null);
            }}
          />
        </div>
        <div className="relative aspect-[1200/630] w-full overflow-hidden border border-border bg-muted">
          {share ? (
            // eslint-disable-next-line @next/next/no-img-element -- ảnh do route /card/s/<mã> vẽ, không qua tối ưu ảnh của Next
            <img src={shareImagePath(share.id)} alt={t.imageAlt} width={1200} height={630} className="absolute inset-0 size-full object-cover" />
          ) : (
            <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-meta text-muted-foreground">{t.preview}</p>
          )}
        </div>
        <div className="flex min-h-9 flex-wrap items-center gap-2">
          {share ? (
            <>
              <ShareActions locale={locale} url={absoluteUrl(shareLinkPath(share.lang, share.id))} image={shareImagePath(share.id)} fileName={`steelreed-${share.id}.png`} />
              <Button asChild size="sm" variant="ghost">
                <a href={sharePagePath(share.lang, share.id)} target="_blank" rel="noopener">
                  <ExternalLink />
                  {t.openPage}
                </a>
              </Button>
              <ShareDeleteButton
                locale={locale}
                id={share.id}
                onDeleted={() => {
                  setShare(null);
                  setDeleted(true);
                }}
              />
            </>
          ) : (
            <Button type="button" size="sm" disabled={isBusy} onClick={() => void create()}>
              {isBusy ? t.creating : t.create}
            </Button>
          )}
        </div>
        {isDeleted && <p role="status" className="text-ui text-muted-foreground">{t.deleted}</p>}
        {error && (
          <p role="alert" className="text-ui text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
