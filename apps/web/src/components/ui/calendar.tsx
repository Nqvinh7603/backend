"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker, type DayPickerProps } from "react-day-picker"
import { enUS, vi } from "react-day-picker/locale"
import { formatMonthCaption, formatWeekdayShort, weekStartsOn } from "@/lib/date-picker"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const NAV_LABELS = {
  vi: { next: "Tháng sau", previous: "Tháng trước" },
  en: { next: "Next month", previous: "Previous month" },
} satisfies Record<Locale, { next: string; previous: string }>

// Lịch kiểu shadcn trên react-day-picker v9, theo token của SteelReed: góc vuông, kẻ tóc, navy cho ngày chọn, không bóng
// (bóng nằm ở lớp popover bọc ngoài). Ô ngày 36px như nút sm. Tiếng Việt: tuần bắt đầu thứ Hai, "Tháng 12, 2026", T2…CN.
function Calendar({ className, classNames, appLocale, showOutsideDays = true, ...props }: DayPickerProps & { appLocale: Locale }) {
  const labels = NAV_LABELS[appLocale]
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      locale={appLocale === "vi" ? vi : enUS}
      weekStartsOn={weekStartsOn(appLocale)}
      formatters={{
        formatCaption: (date) => formatMonthCaption(date, appLocale),
        formatWeekdayName: (date) => formatWeekdayShort(date, appLocale),
      }}
      labels={{ labelNext: () => labels.next, labelPrevious: () => labels.previous }}
      data-slot="calendar"
      className={cn("p-3 text-ui", className)}
      classNames={{
        root: "w-fit",
        months: "relative flex flex-col gap-4 md:flex-row md:gap-6",
        month: "flex w-full flex-col gap-3",
        nav: "absolute inset-x-0 top-0 flex h-8 items-center justify-between",
        button_previous:
          "inline-flex size-8 cursor-pointer items-center justify-center text-muted-foreground outline-none hover:bg-item-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
        button_next:
          "inline-flex size-8 cursor-pointer items-center justify-center text-muted-foreground outline-none hover:bg-item-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
        month_caption: "flex h-8 items-center justify-center px-8",
        caption_label: "text-ui font-semibold text-foreground select-none",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-9 pb-1 text-center text-meta font-medium text-muted-foreground select-none",
        week: "mt-0.5 flex w-full",
        day: "group/day relative size-9 p-0 text-center select-none",
        day_button:
          "inline-flex size-9 cursor-pointer items-center justify-center text-ui tabular-nums text-foreground outline-none hover:bg-item-hover focus-visible:relative focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
        today: "font-semibold text-primary [&>button]:text-primary [&>button]:shadow-[inset_0_-2px_0_0_var(--primary)]",
        selected:
          "[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground [&>button]:shadow-none [&>button:hover]:bg-primary/90",
        range_start: "bg-primary/10",
        range_end: "bg-primary/10",
        // "!" để thắng lớp của selected (ô giữa khoảng cũng mang selected).
        range_middle:
          "bg-primary/10 [&>button]:bg-transparent! [&>button]:font-normal! [&>button]:text-foreground! [&>button:hover]:bg-primary/15!",
        outside: "[&>button]:text-muted-foreground/60 aria-selected:[&>button]:text-muted-foreground",
        disabled: "[&>button]:text-muted-foreground/40 [&>button]:hover:bg-transparent",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: chevronClass }) =>
          orientation === "left" ? <ChevronLeft aria-hidden className={cn("size-4", chevronClass)} /> : <ChevronRight aria-hidden className={cn("size-4", chevronClass)} />,
      }}
      {...props}
    />
  )
}

export { Calendar }
