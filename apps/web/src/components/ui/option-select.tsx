"use client";

import type * as React from "react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "./select";

export type SelectOption = { value: string; label: React.ReactNode };
export type SelectOptionGroup = { label: string; options: SelectOption[] };

// Radix cấm SelectItem value="" (chuỗi rỗng là "chưa chọn"), mà form của site dùng "" cho "Tất cả / Ngẫu nhiên":
// đổi qua lại một giá trị canh gác để phía gọi vẫn thấy "".
export const EMPTY_OPTION = "__empty__";
export const toItemValue = (value: string) => (value === "" ? EMPTY_OPTION : value);
export const fromItemValue = (value: string) => (value === EMPTY_OPTION ? "" : value);

// Ô chọn thay cho <select> gốc của trình duyệt (eslint cấm <select>): trigger rộng hết khung, danh sách cuộn trong
// popover cao tối đa 320px, mục cao 40px trên điện thoại. Có `groups` thì mỗi nhóm một tiêu đề; `options` (nếu có)
// đứng trước các nhóm (vd. "Ngẫu nhiên").
export function OptionSelect({
  id,
  value,
  onValueChange,
  options = [],
  groups = [],
  disabled,
  className,
  contentClassName,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options?: SelectOption[];
  groups?: SelectOptionGroup[];
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
  "aria-label"?: string;
}) {
  const item = (option: SelectOption) => (
    <SelectItem key={option.value} value={toItemValue(option.value)} className="min-h-10 md:min-h-9">
      {option.label}
    </SelectItem>
  );
  return (
    <Select value={toItemValue(value)} onValueChange={(next) => onValueChange(fromItemValue(next))} disabled={disabled}>
      <SelectTrigger id={id} aria-label={ariaLabel} className={cn("w-full min-w-0 bg-background", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start" className={cn("max-h-[min(20rem,var(--radix-select-content-available-height))]", contentClassName)}>
        {options.map(item)}
        {groups.map((group, index) => (
          <SelectGroup key={group.label}>
            {(index > 0 || options.length > 0) && <SelectSeparator />}
            <SelectLabel>{group.label}</SelectLabel>
            {group.options.map(item)}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
