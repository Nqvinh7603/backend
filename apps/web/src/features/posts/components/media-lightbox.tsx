"use client";

import { ExternalLink, Maximize, Minus, Plus, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { diagramNaturalSize, fitTransform, zoomAroundCenter, type Size, type Transform } from "../zoom-math";

// Khung phóng to toàn màn hình của một sơ đồ hay một hình (mở từ media-zoom.tsx, tải động lúc cần).
// Sơ đồ: chép nguyên SVG trong bài (giữ id nên <style> bên trong vẫn ăn), đặt trong .zoom-diagram để biến màu --dg-*
// của nền tối (prose.css) áp vào; Dialog portal ra body, .dark nằm ở <html> nên vẫn kế thừa.
// Mặc định vừa màn hình; cuộn chuột / chụm hai ngón để phóng, kéo để di chuyển, nhấp đúp để phóng vào chỗ đó, Esc đóng.

export type ZoomTarget =
  | { kind: "diagram"; origin: HTMLElement; svg: SVGSVGElement; href: string; caption: string }
  | { kind: "image"; origin: HTMLElement; src: string; href: string; caption: string; width: number; height: number };

export type ZoomLabels = {
  hint: string;
  openDiagram: string;
  openImage: string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
  actual: string;
  newTab: string;
  close: string;
  gestures: string;
  zoomLevel: string;
  swipe: string;
};

const PADDING = 24;

function naturalSize(target: ZoomTarget): Size {
  if (target.kind === "image") return { width: target.width, height: target.height };
  const rect = target.svg.getBoundingClientRect();
  return diagramNaturalSize(target.svg.style.getPropertyValue("--dg-w"), target.svg.getAttribute("viewBox"), {
    width: rect.width,
    height: rect.height,
  });
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function MediaLightbox({ target, labels, onClose }: { target: ZoomTarget; labels: ZoomLabels; onClose: () => void }) {
  const [size] = useState(() => naturalSize(target));
  const [reduced] = useState(prefersReducedMotion);
  const [viewport, setViewport] = useState<Size | null>(null);
  const [initial, setInitial] = useState<Transform | null>(null);
  const [scale, setScale] = useState(0);
  // Callback ref: Dialog dựng nội dung trong portal sau lần render đầu, nên ref thường còn null ở effect đầu tiên.
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<ReactZoomPanPinchRef>(null);
  const atFitRef = useRef(true);
  const time = reduced ? 0 : 200;
  const maxFit = target.kind === "image" ? 1 : 2;

  // Đo khung; lần đầu tính mức vừa màn hình, sau đó nếu đang ở mức vừa màn hình thì vừa lại khi đổi cỡ cửa sổ.
  useLayoutEffect(() => {
    if (!stage) return;
    const measure = () => {
      const next = { width: stage.clientWidth, height: stage.clientHeight };
      if (next.width === 0 || next.height === 0) return;
      setViewport(next);
      setInitial((current) => current ?? fitTransform(size, next, PADDING, maxFit));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stage, size, maxFit]);

  useEffect(() => {
    if (!viewport || !atFitRef.current || !apiRef.current) return;
    const fit = fitTransform(size, viewport, PADDING, maxFit);
    apiRef.current.setTransform(fit.x, fit.y, fit.scale, 0);
  }, [viewport, size, maxFit]);

  // Chép SVG vào khung khi TransformComponent đã dựng.
  useLayoutEffect(() => {
    const host = contentRef.current;
    if (!host || !initial || target.kind !== "diagram") return;
    const clone = target.svg.cloneNode(true) as SVGSVGElement;
    clone.style.width = `${size.width}px`;
    clone.style.height = `${size.height}px`;
    clone.style.maxWidth = "none";
    clone.style.minWidth = "0";
    clone.style.display = "block";
    clone.removeAttribute("tabindex");
    host.replaceChildren(clone);
    return () => host.replaceChildren();
  }, [initial, target, size]);

  const fitNow = useCallback(() => {
    const api = apiRef.current;
    if (!api || !viewport) return;
    const fit = fitTransform(size, viewport, PADDING, maxFit);
    api.setTransform(fit.x, fit.y, fit.scale, time);
    atFitRef.current = true;
  }, [viewport, size, maxFit, time]);

  const actualSize = useCallback(() => {
    const api = apiRef.current;
    if (!api || !viewport) return;
    const { scale: s, positionX, positionY } = api.state;
    const next = zoomAroundCenter({ scale: s, x: positionX, y: positionY }, viewport, 1);
    api.setTransform(next.x, next.y, next.scale, time);
    atFitRef.current = false;
  }, [viewport, time]);

  const fitScale = initial?.scale ?? 1;
  const minScale = Math.min(fitScale, 1) * 0.5;
  const maxScale = Math.max(fitScale * 8, 4);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        // Không có DialogTrigger: tự trả focus về sơ đồ / hình đã mở (Radix mặc định focus trigger, ở đây là null).
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (target.origin.isConnected) target.origin.focus({ preventScroll: true });
        }}
        className="zoom-lightbox top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-background p-0 shadow-none sm:max-w-none motion-reduce:animate-none"
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4">
          <DialogTitle className="min-w-0 flex-1 truncate text-ui font-semibold text-foreground">
            {target.caption || (target.kind === "image" ? labels.openImage : labels.openDiagram)}
          </DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon-sm" aria-label={labels.close} title={`${labels.close} (Esc)`}>
              <X />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription className="sr-only">{labels.gestures}</DialogDescription>

        <div
          ref={setStage}
          className={`relative min-h-0 flex-1 overflow-hidden touch-none ${target.kind === "diagram" ? "bg-card" : "bg-muted"}`}
        >
          {viewport && initial && (
            <TransformWrapper
              ref={apiRef}
              initialScale={initial.scale}
              initialPositionX={initial.x}
              initialPositionY={initial.y}
              minScale={minScale}
              maxScale={maxScale}
              limitToBounds={false}
              smooth
              wheel={{ step: 0.15 }}
              pinch={{ step: 5 }}
              doubleClick={{ mode: "zoomIn", step: 0.7, animationTime: time }}
              zoomAnimation={{ disabled: reduced }}
              velocityAnimation={{ disabled: reduced }}
              autoAlignment={{ disabled: true }}
              keyboard={{ disabled: false, animationTime: time }}
              onInit={(ref) => setScale(ref.state.scale)}
              onTransform={(_, state) => setScale(state.scale)}
              onPanningStart={() => (atFitRef.current = false)}
              onZoomStart={() => (atFitRef.current = false)}
              onWheelStart={() => (atFitRef.current = false)}
              onPinchStart={() => (atFitRef.current = false)}
            >
              <TransformComponent wrapperStyle={{ width: "100%", height: "100%", cursor: "grab" }}>
                {target.kind === "diagram" ? (
                  <div ref={contentRef} className="zoom-diagram" style={{ width: size.width, height: size.height }} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- hình trong bài, đã có src thật, không qua next/image
                  <img src={target.src} alt={target.caption} width={size.width} height={size.height} draggable={false} className="block max-w-none" />
                )}
              </TransformComponent>
            </TransformWrapper>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-center gap-1 border-t border-border px-3 py-2">
          <Button variant="ghost" size="icon-sm" aria-label={labels.zoomOut} title={labels.zoomOut} onClick={() => { atFitRef.current = false; apiRef.current?.zoomOut(0.4, time); }}>
            <Minus />
          </Button>
          <span className="min-w-14 text-center text-meta text-muted-foreground tabular-nums" aria-label={labels.zoomLevel} aria-live="polite">
            {scale ? `${Math.round(scale * 100)}%` : ""}
          </span>
          <Button variant="ghost" size="icon-sm" aria-label={labels.zoomIn} title={labels.zoomIn} onClick={() => { atFitRef.current = false; apiRef.current?.zoomIn(0.4, time); }}>
            <Plus />
          </Button>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <Button variant="ghost" size="sm" aria-label={labels.fit} title={labels.fit} onClick={fitNow}>
            <Maximize />
            <span className="hidden sm:inline">{labels.fit}</span>
          </Button>
          <Button variant="ghost" size="sm" aria-label={labels.actual} title={labels.actual} onClick={actualSize} className="tabular-nums">
            1:1
          </Button>
          {target.href && (
            <Button variant="ghost" size="sm" asChild>
              <a href={target.href} target="_blank" rel="noopener" aria-label={labels.newTab} title={labels.newTab}>
                <ExternalLink />
                <span className="hidden sm:inline">{labels.newTab}</span>
              </a>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
