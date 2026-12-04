// Phép tính của phần phóng to sơ đồ và hình (components/media-zoom.tsx, media-lightbox.tsx): thuần, không đụng DOM.

export type Size = { width: number; height: number };
export type Transform = { scale: number; x: number; y: number };

// Sơ đồ trong cột co vừa bề ngang cột (giữ tỉ lệ); hẹp hơn cột thì giữ cỡ tự nhiên (--dg-w). Không co dưới MIN_DIAGRAM_SCALE
// (chữ 15px của build-diagrams → ≥ 12px): rộng hơn thì tràn, khung cuộn ngang (overflow = true, hiện nhãn "Kéo ngang để xem").
// prose.css viết đúng quy tắc này bằng CSS; hàm này là bản đối chiếu để test.
export const MIN_DIAGRAM_SCALE = 0.8;
export function inlineDiagramWidth(natural: number, column: number) {
  const width = Math.max(0, Math.max(Math.min(natural, column), natural * MIN_DIAGRAM_SCALE));
  return { width, scale: natural > 0 ? width / natural : 1, overflow: width > column };
}

// Dấu hiệu còn nội dung ở mép của khung cuộn ngang (mờ dần ở mép phải). Sai số 1px vì scrollLeft có thể lẻ.
export function edgeHints(scrollLeft: number, scrollWidth: number, clientWidth: number) {
  return {
    overflow: scrollWidth > clientWidth + 1,
    left: scrollLeft > 1,
    right: scrollLeft + clientWidth < scrollWidth - 1,
  };
}

// Vừa màn hình: cả nội dung nằm trong khung (chừa lề), ở giữa; không phóng quá maxScale (hình bitmap: 1, khỏi vỡ).
export function fitTransform(content: Size, viewport: Size, padding = 24, maxScale = 2): Transform {
  if (content.width <= 0 || content.height <= 0) return { scale: 1, x: 0, y: 0 };
  const availW = Math.max(1, viewport.width - padding * 2);
  const availH = Math.max(1, viewport.height - padding * 2);
  const scale = Math.min(availW / content.width, availH / content.height, maxScale);
  return {
    scale,
    x: (viewport.width - content.width * scale) / 2,
    y: (viewport.height - content.height * scale) / 2,
  };
}

// Đổi mức phóng mà giữ nguyên điểm nằm ở tâm khung (nút 1:1).
export function zoomAroundCenter(current: Transform, viewport: Size, scale: number): Transform {
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  const px = (cx - current.x) / current.scale;
  const py = (cy - current.y) / current.scale;
  return { scale, x: cx - px * scale, y: cy - py * scale };
}

// Cỡ tự nhiên của SVG sơ đồ: rộng lấy từ --dg-w (build-diagrams ghi sẵn), cao theo tỉ lệ viewBox.
export function diagramNaturalSize(dgWidth: string | null | undefined, viewBox: string | null | undefined, fallback: Size): Size {
  const width = Number.parseFloat(dgWidth ?? "");
  const box = (viewBox ?? "").trim().split(/[\s,]+/).map(Number);
  const ratio = box.length === 4 && box[2] > 0 && box[3] > 0 ? box[3] / box[2] : fallback.width > 0 ? fallback.height / fallback.width : 0;
  if (!(width > 0) || !(ratio > 0)) return fallback;
  return { width, height: width * ratio };
}
