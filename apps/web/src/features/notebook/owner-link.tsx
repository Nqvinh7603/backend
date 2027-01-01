"use client";

import Link from "next/link";
import { useCurrentUser } from "@/features/auth/current-user";

// Link qua lại giữa bản đầy đủ và bản xem trước để soát nội dung: chỉ quản trị thấy. Khách và người mua không cần nó.
export function OwnerLink({ href, label }: { href: string; label: string }) {
  const { realUser } = useCurrentUser();
  if (!realUser?.bypass) return null;
  return (
    <Link href={href} className="inline-flex min-h-6 items-center font-semibold text-primary underline-offset-4 hover:underline">
      {label}
    </Link>
  );
}
