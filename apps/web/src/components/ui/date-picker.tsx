"use client"

import * as React from "react"
import { CalendarDays, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatDay, formatRange, isDayAllowed, orderRange, parseDay, PRESET_LABELS, presetRange, RANGE_PRESETS, toDay, type DayRange } from "@/lib/date-picker"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const TEXT = {
  vi: { pickDay: "Chọn ngày", pickRange: "Chọn khoảng ngày", today: "Hôm nay", clear: "Xoá", presets: "Chọn nhanh", pickEnd: "Bấm ngày kết thúc", time: "Giờ" },
  en: { pickDay: "Pick a date", pickRange: "Pick a date range", today: "Today", clear: "Clear", presets: "Quick ranges", pickEnd: "Pick the end date", time: "Time" },
} satisfies Record<Locale, Record<string, string>>

// Nút mở lịch trông như Input / SelectTrigger: cùng cao (44 điện thoại, 40 từ md; bộ lọc truyền h-9), viền, nền, vòng focus.
const TRIGGER =
  "flex h-11 w-full min-w-0 cursor-pointer items-center gap-2 border border-input bg-card px-3 text-left text-base whitespace-nowrap transition-colors outline-none md:h-10 md:text-ui focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-expanded:border-ring aria-invalid:border-destructive dark:bg-input/10"

function useIsWide(query = "(min-width: 768px)") {
  return React.useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener("change", onChange)
      return () => media.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => true,
  )
}

function TriggerFace({ text, placeholder }: { text: string; placeholder: string }) {
  return (
    <>
      <CalendarDays aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className={cn("min-w-0 flex-1 truncate tabular-nums", !text && "text-muted-foreground")}>{text || placeholder}</span>
    </>
  )
}

type DatePickerProps = {
  /** "yyyy-MM-dd" hoặc "" như <input type="date">. */
  value: string
  onChange: (value: string) => void
  locale: Locale
  id?: string
  min?: string
  max?: string
  placeholder?: string
  /** Hiện nút Xoá trong lịch (mặc định có). */
  isClearable?: boolean
  disabled?: boolean
  autoFocus?: boolean
  className?: string
  "aria-label"?: string
}

// Chọn một ngày. Giá trị vào ra vẫn là chuỗi "yyyy-MM-dd", min / max cũng vậy (ngày ngoài khoảng bị khoá trên lịch).
function DatePicker({ value, onChange, locale, id, min, max, placeholder, isClearable = true, disabled, autoFocus, className, "aria-label": ariaLabel }: DatePickerProps) {
  const t = TEXT[locale]
  const [isOpen, setOpen] = React.useState(false)
  const text = formatDay(value, locale)
  const pick = (day: string) => {
    onChange(day)
    setOpen(false)
  }
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          autoFocus={autoFocus}
          aria-label={ariaLabel ? `${ariaLabel}${text ? `: ${text}` : ""}` : undefined}
          aria-haspopup="dialog"
          data-slot="date-picker"
          className={cn(TRIGGER, className)}
        >
          <TriggerFace text={text} placeholder={placeholder ?? t.pickDay} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" aria-label={ariaLabel ?? t.pickDay}>
        <SinglePanel locale={locale} value={value} min={min} max={max} isClearable={isClearable} onPick={pick} />
      </PopoverContent>
    </Popover>
  )
}

// Thân popover tách riêng: "hôm nay" chỉ tính khi lịch mở trên trình duyệt, không lúc prerender.
function SinglePanel({ locale, value, min, max, isClearable, onPick }: { locale: Locale; value: string; min?: string; max?: string; isClearable: boolean; onPick: (day: string) => void }) {
  const t = TEXT[locale]
  const selected = parseDay(value)
  const today = toDay(new Date())
  return (
    <>
      <Calendar
        appLocale={locale}
        mode="single"
        autoFocus
        required
        selected={selected}
        defaultMonth={selected ?? parseDay(max && today > max ? max : min && today < min ? min : today)}
        disabled={bounds(min, max)}
        onSelect={(date) => onPick(toDay(date))}
      />
      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
        <Button type="button" variant="ghost" size="sm" disabled={!isDayAllowed(today, min, max)} onClick={() => onPick(today)}>
          {t.today}
        </Button>
        {isClearable && value && (
          <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onPick("")}>
            <X aria-hidden />
            {t.clear}
          </Button>
        )}
      </div>
    </>
  )
}

function bounds(min?: string, max?: string) {
  const [before, after] = [parseDay(min), parseDay(max)]
  return [...(before ? [{ before }] : []), ...(after ? [{ after }] : [])]
}

type DateRangePickerProps = {
  from: string
  to: string
  onChange: (range: DayRange) => void
  locale: Locale
  id?: string
  min?: string
  max?: string
  placeholder?: string
  /** Các mốc nhanh Hôm nay, 7 / 30 ngày qua, Tháng này, Tháng trước (mặc định có). */
  hasPresets?: boolean
  disabled?: boolean
  className?: string
  "aria-label"?: string
}

// Chọn khoảng ngày cho bộ lọc: bấm ngày đầu rồi ngày cuối (bấm ngược thì tự đảo), đủ hai đầu mới đổi bộ lọc và đóng lịch.
// Đóng khi mới bấm một ngày thì lọc đúng ngày đó. Hai tháng từ md, một tháng ở điện thoại; mốc nhanh bên trái (trên ở điện thoại).
function DateRangePicker({ from, to, onChange, locale, id, min, max, placeholder, hasPresets = true, disabled, className, "aria-label": ariaLabel }: DateRangePickerProps) {
  const t = TEXT[locale]
  const [isOpen, setOpen] = React.useState(false)
  const [anchor, setAnchor] = React.useState<string | null>(null)
  const text = formatRange(from, to, locale)

  const commit = (range: DayRange) => {
    setAnchor(null)
    onChange(range)
    setOpen(false)
  }
  const openChange = (next: boolean) => {
    if (!next && anchor) {
      commit({ from: anchor, to: anchor })
      return
    }
    setAnchor(null)
    setOpen(next)
  }

  return (
    <Popover open={isOpen} onOpenChange={openChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel}${text ? `: ${text}` : ""}` : undefined}
          aria-haspopup="dialog"
          data-slot="date-range-picker"
          className={cn(TRIGGER, className)}
        >
          <TriggerFace text={text} placeholder={placeholder ?? t.pickRange} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto max-w-[calc(100vw-1rem)] p-0" aria-label={ariaLabel ?? t.pickRange} collisionPadding={8}>
        <RangePanel locale={locale} from={from} to={to} min={min} max={max} hasPresets={hasPresets} anchor={anchor} onAnchor={setAnchor} onCommit={commit} />
      </PopoverContent>
    </Popover>
  )
}

function RangePanel({ locale, from, to, min, max, hasPresets, anchor, onAnchor, onCommit }: { locale: Locale; from: string; to: string; min?: string; max?: string; hasPresets: boolean; anchor: string | null; onAnchor: (day: string) => void; onCommit: (range: DayRange) => void }) {
  const t = TEXT[locale]
  const isWide = useIsWide()
  const text = formatRange(from, to, locale)
  const shown = anchor ? { from: parseDay(anchor), to: undefined } : { from: parseDay(from), to: parseDay(to) }
  const today = new Date()
  const end = parseDay(to) ?? parseDay(from) ?? (max && toDay(today) > max ? parseDay(max)! : today)
  // Hai tháng: tháng cuối là tháng của ngày cuối, để khoảng vừa chọn nằm trọn trong khung.
  const firstMonth = new Date(end.getFullYear(), end.getMonth() - (isWide ? 1 : 0), 1)
  return (
        <div className="flex flex-col md:flex-row">
          {hasPresets && (
            <div role="group" aria-label={t.presets} className="flex flex-wrap gap-1 border-b border-border p-2 md:w-36 md:flex-col md:flex-nowrap md:border-r md:border-b-0">
              {RANGE_PRESETS.map((preset) => {
                const range = presetRange(preset, today)
                const isActive = range.from === from && range.to === to
                const isAllowed = (!min || range.from >= min) && (!max || range.to <= max)
                return (
                  <Button key={preset} type="button" variant="ghost" size="sm" aria-pressed={isActive} disabled={!isAllowed} className={cn("justify-start font-medium text-nav-foreground", isActive && "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary")} onClick={() => onCommit(range)}>
                    {PRESET_LABELS[locale][preset]}
                  </Button>
                )
              })}
              {(from || to) && (
                <Button type="button" variant="ghost" size="sm" className="justify-start font-medium text-muted-foreground md:mt-auto" onClick={() => onCommit({ from: "", to: "" })}>
                  <X aria-hidden />
                  {t.clear}
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-col">
            <Calendar
              appLocale={locale}
              mode="range"
              autoFocus
              numberOfMonths={isWide ? 2 : 1}
              defaultMonth={firstMonth}
              selected={shown}
              showOutsideDays={false}
              disabled={bounds(min, max)}
              onSelect={(_, day) => {
                const picked = toDay(day)
                if (anchor) onCommit(orderRange(anchor, picked))
                else onAnchor(picked)
              }}
            />
            <p aria-live="polite" className="min-h-8 border-t border-border px-3 py-2 text-meta text-muted-foreground">
              {anchor ? `${formatDay(anchor, locale)} – ${t.pickEnd}` : text || t.pickRange}
            </p>
          </div>
        </div>
  )
}

type DateTimePickerProps = {
  /** "yyyy-MM-ddTHH:mm" hoặc "" như <input type="datetime-local">. */
  value: string
  onChange: (value: string) => void
  locale: Locale
  id?: string
  min?: string
  /** Giờ điền sẵn khi mới chọn ngày mà chưa có giờ. */
  defaultTime?: string
  isClearable?: boolean
  className?: string
}

// Ngày + giờ: lịch như DatePicker, giờ là ô HH:mm gõ tay (phím lên / xuống đổi từng phần), bỏ nút đồng hồ của trình duyệt.
function DateTimePicker({ value, onChange, locale, id, min, defaultTime = "09:00", isClearable, className }: DateTimePickerProps) {
  const t = TEXT[locale]
  const [day, time] = value ? [value.slice(0, 10), value.slice(11, 16)] : ["", ""]
  return (
    <div className={cn("flex min-w-0 flex-1 gap-2", className)}>
      <DatePicker id={id} locale={locale} value={day} min={min} isClearable={isClearable} onChange={(next) => onChange(next ? `${next}T${time || defaultTime}` : "")} className="flex-1" />
      <input
        type="time"
        aria-label={t.time}
        value={time}
        disabled={!day}
        onChange={(event) => event.target.value && onChange(`${day}T${event.target.value}`)}
        className="h-11 w-28 shrink-0 border border-input bg-card px-3 text-base tabular-nums outline-none md:h-10 md:text-ui focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/10 [&::-webkit-calendar-picker-indicator]:hidden"
      />
    </div>
  )
}

export { DatePicker, DateRangePicker, DateTimePicker }
