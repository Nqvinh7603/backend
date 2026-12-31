"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

// Mở hoặc thu gọn mọi chương trong lộ trình (các <details> nằm trong phần tử có id này).
export function CurriculumToggle({ target, openAll, closeAll }: { target: string; openAll: string; closeAll: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const toggle = () => {
    for (const item of document.querySelectorAll<HTMLDetailsElement>(`#${target} details`)) item.open = !isOpen;
    setIsOpen(!isOpen);
  };
  return (
    <Button type="button" variant="ghost" size="sm" className="-mr-3" onClick={toggle}>
      {isOpen ? closeAll : openAll}
    </Button>
  );
}
