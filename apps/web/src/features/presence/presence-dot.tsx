import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { cn } from "@/lib/utils";

// Chấm xanh "đang online" như Messenger / Zalo: tròn, góc dưới phải của ảnh đại diện, ≈ 28% cỡ ảnh, màu success (không glow),
// viền cùng màu nền để tách khỏi ảnh. Đặt trong một khung relative (Avatar đã relative). ringClassName đổi màu viền theo nền
// nơi đặt (ring-card trong bảng, ring-background trên nền trang).
export function PresenceDot({ label, className, ringClassName = "ring-background" }: { label: string; className?: string; ringClassName?: string }) {
  return <span role="img" aria-label={label} title={label} className={cn("absolute right-0 bottom-0 z-10 block size-[28%] min-h-2 min-w-2 rounded-full bg-success ring-2", ringClassName, className)} />;
}

// Ảnh đại diện (hoặc chữ cái đầu) kèm chấm khi online. Dùng lại được ở bảng xếp hạng / hồ sơ sau này; hiện chỉ dùng trong quản trị,
// không bày công khai trên ảnh của người khác.
export function AvatarWithPresence({ id, name, email, src, online, onlineLabel, className, ringClassName }: { id?: number | string | null; name: string; email?: string | null; src?: string | null; online: boolean; onlineLabel: string; className?: string; ringClassName?: string }) {
  return (
    <Avatar className={className}>
      {src && <AvatarImage src={src} alt="" referrerPolicy="no-referrer" />}
      <MemberFallback id={id} name={name} email={email} />
      {online && <PresenceDot label={onlineLabel} ringClassName={ringClassName} />}
    </Avatar>
  );
}

// Chấm nhỏ đứng một mình cạnh chữ ("● 12 người đang ôn", "● Đang online: 4").
export function InlinePresenceDot({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full bg-success", className)} />;
}
