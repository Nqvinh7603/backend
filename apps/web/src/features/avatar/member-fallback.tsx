import { AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { avatarColor, avatarInitial } from "./member-avatar";

// Phần "chưa có ảnh" của <Avatar> (components/ui/avatar) cho mọi chỗ hiện thành viên: chữ cái đầu trắng trên màu chặng.
export function MemberFallback({ id, name, email, className }: { id?: string | number | null; name?: string | null; email?: string | null; className?: string }) {
  return (
    <AvatarFallback className={cn("font-semibold text-white", className)} style={{ backgroundColor: avatarColor(id ?? email ?? name) }}>
      {avatarInitial(name, email)}
    </AvatarFallback>
  );
}
