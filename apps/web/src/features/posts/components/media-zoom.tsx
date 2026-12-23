"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { edgeHints } from "../zoom-math";
import type { ZoomLabels, ZoomTarget } from "./media-lightbox";

// Phóng to sơ đồ và hình trong thân bài (bài viết, đáp án câu phỏng vấn, trang sách): một bộ nghe chung cho cả trang
// (mount một lần ở layout, như CodeCopy), nên HTML tĩnh Cloudflare cache vẫn dùng được và nội dung tải sau (đáp án mở ra,
// chuyển trang phía client) cũng được gắn nhờ MutationObserver. Chỉ thêm thuộc tính và phần tử absolute: không xê dịch bố cục.
// Khung phóng to (media-lightbox.tsx, kèm react-zoom-pan-pinch) chỉ tải khi rê chuột / focus vào hay mở lần đầu.
const loadLightbox = () => import("./media-lightbox");
const MediaLightbox = lazy(loadLightbox);

const SELECTOR = ".prose figure.diagram:not(.diagram-missing), .prose img";
const MIN_IMAGE_PX = 48;

const ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/></svg>`;

function captionOf(el: Element): string {
  if (el instanceof HTMLImageElement) {
    const figcaption = el.closest("figure")?.querySelector("figcaption")?.textContent;
    return (figcaption || el.alt || el.title || "").trim();
  }
  const figcaption = el.querySelector("figcaption")?.textContent;
  return (figcaption || el.querySelector("svg")?.getAttribute("aria-label") || "").trim();
}

function targetOf(el: HTMLElement): ZoomTarget | null {
  const caption = captionOf(el);
  if (el instanceof HTMLImageElement) {
    const src = el.currentSrc || el.src;
    if (!src) return null;
    const rect = el.getBoundingClientRect();
    return {
      kind: "image",
      origin: el,
      src,
      href: src,
      caption,
      width: el.naturalWidth || rect.width,
      height: el.naturalHeight || rect.height,
    };
  }
  const svg = el.querySelector("svg");
  if (!svg) return null;
  // data-diagram="" (chương khoá học): SVG chỉ có trong trang, không có file để mở ở tab mới.
  const key = el.dataset.diagram ?? svg.id.replace(/^dg-/, "");
  return { kind: "diagram", origin: el, svg, href: key ? `/diagrams/${key}.svg` : "", caption };
}

export function MediaZoom({ labels }: { labels: ZoomLabels }) {
  const [target, setTarget] = useState<ZoomTarget | null>(null);
  const labelsRef = useRef(labels);

  useEffect(() => {
    labelsRef.current = labels;
  }, [labels]);

  useEffect(() => {
    const resize = new ResizeObserver((entries) => entries.forEach((entry) => updateEdges(entry.target as HTMLElement)));
    // Nhãn nổi dùng chung cho hình (img không có ::after, bọc thêm thì xê dịch bố cục).
    const floating = document.createElement("span");
    floating.className = "zoom-hint";
    floating.setAttribute("aria-hidden", "true");
    floating.style.position = "absolute";
    floating.style.right = "auto";
    let floatingFor: Element | null = null;

    function updateEdges(scroller: HTMLElement) {
      const figure = scroller.parentElement;
      if (!figure) return;
      const hints = edgeHints(scroller.scrollLeft, scroller.scrollWidth, scroller.clientWidth);
      figure.toggleAttribute("data-overflow", hints.overflow);
      figure.toggleAttribute("data-more-right", hints.right);
    }

    function enhance(root: ParentNode) {
      const l = labelsRef.current;
      root.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
        if (el.dataset.zoom) return;
        const isImage = el instanceof HTMLImageElement;
        if (isImage) {
          if (el.closest("a, button")) return;
          const w = el.naturalWidth || el.width;
          if (w && w < MIN_IMAGE_PX) return;
        }
        const caption = captionOf(el);
        el.dataset.zoom = isImage ? "image" : "diagram";
        el.tabIndex = 0;
        el.setAttribute("role", "button");
        el.setAttribute("aria-haspopup", "dialog");
        el.setAttribute("aria-label", `${isImage ? l.openImage : l.openDiagram}${caption ? `: ${caption}` : ""}`);
        if (!isImage) {
          const hint = document.createElement("span");
          hint.className = "zoom-hint";
          hint.setAttribute("aria-hidden", "true");
          hint.innerHTML = `${ICON}<span></span>`;
          hint.lastElementChild!.textContent = l.hint;
          el.append(hint);
          // Sơ đồ rộng không co dưới 80% (chữ ≥ 12px) nên cuộn ngang: nhãn góc trên trái chỉ hiện khi tràn (prose.css).
          const swipe = document.createElement("span");
          swipe.className = "swipe-hint";
          swipe.setAttribute("aria-hidden", "true");
          swipe.textContent = `${l.swipe} →`;
          el.append(swipe);
          const scroller = el.querySelector<HTMLElement>(":scope > .diagram-scroll");
          if (scroller) {
            resize.observe(scroller);
            updateEdges(scroller);
          }
        }
      });
    }

    function open(el: HTMLElement) {
      const next = targetOf(el);
      if (next) setTarget(next);
    }

    const zoomableFrom = (node: EventTarget | null) =>
      node instanceof Element ? node.closest<HTMLElement>("[data-zoom]") : null;

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const el = zoomableFrom(event.target);
      if (!el || (event.target as Element).closest("a")) return;
      // Kéo chọn chữ trong sơ đồ thì không mở.
      if (String(window.getSelection() ?? "").length > 0) return;
      event.preventDefault();
      open(el);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const el = zoomableFrom(event.target);
      if (!el || event.target !== el) return;
      event.preventDefault();
      open(el);
    };
    const showFloating = (el: HTMLElement | null) => {
      if (!el || el.dataset.zoom !== "image") return;
      void loadLightbox();
      const rect = el.getBoundingClientRect();
      if (!floating.firstChild) {
        floating.innerHTML = `${ICON}<span></span>`;
        floating.lastElementChild!.textContent = labelsRef.current.hint;
      }
      if (!floating.isConnected) document.body.append(floating);
      floating.style.top = `${rect.top + window.scrollY + 8}px`;
      floating.style.left = `${rect.right + window.scrollX - 8}px`;
      floating.style.transform = "translateX(-100%)";
      floating.classList.add("is-visible");
      floatingFor = el;
    };
    const hideFloating = (el: Element | null) => {
      if (el && el === floatingFor) {
        floating.classList.remove("is-visible");
        floatingFor = null;
      }
    };
    const onOver = (event: Event) => {
      const el = zoomableFrom(event.target);
      if (!el) return;
      void loadLightbox();
      showFloating(el);
    };
    const onOut = (event: Event) => {
      const el = zoomableFrom(event.target);
      const related = (event as MouseEvent | FocusEvent).relatedTarget;
      if (el && !(related instanceof Node && el.contains(related))) hideFloating(el);
    };
    const onScroll = (event: Event) => {
      const el = event.target;
      if (el instanceof HTMLElement && el.classList.contains("diagram-scroll")) updateEdges(el);
    };

    enhance(document);
    let frame = 0;
    const mutations = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => enhance(document));
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    // Hình tải muộn (loading=lazy): cỡ thật mới biết lúc load.
    const onLoad = (event: Event) => {
      if (event.target instanceof HTMLImageElement && event.target.closest(".prose")) enhance(event.target.parentElement ?? document);
    };

    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("focusin", onOver);
    document.addEventListener("focusout", onOut);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("load", onLoad, true);
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      floating.remove();
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("focusin", onOver);
      document.removeEventListener("focusout", onOut);
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("load", onLoad, true);
    };
  }, []);

  if (!target) return null;
  return (
    <Suspense fallback={null}>
      <MediaLightbox target={target} labels={labels} onClose={() => setTarget(null)} />
    </Suspense>
  );
}
