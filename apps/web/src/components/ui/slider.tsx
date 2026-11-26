"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Slider as SliderPrimitive } from "radix-ui"

// Thanh trượt một nút: rãnh kẻ tóc 2px, phần đã chọn màu primary, nút vuông 16px.
function Slider({ className, thumbLabel, ...props }: React.ComponentProps<typeof SliderPrimitive.Root> & { thumbLabel?: string }) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn("relative flex h-6 w-full touch-none items-center select-none data-[disabled]:opacity-50", className)}
      {...props}
    >
      <SliderPrimitive.Track data-slot="slider-track" className="relative h-0.5 w-full grow bg-border-strong">
        <SliderPrimitive.Range data-slot="slider-range" className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        data-slot="slider-thumb"
        aria-label={thumbLabel}
        className="block size-4 cursor-grab border-2 border-primary bg-card transition-[box-shadow] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing data-[disabled]:cursor-not-allowed"
      />
    </SliderPrimitive.Root>
  )
}

export { Slider }
