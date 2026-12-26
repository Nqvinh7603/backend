import { coin, mirror, stroke } from "./parts";
import { quad } from "./quad";

// Heo (Hợi).
export const hoi = quad({
  crop: "sys",
  slow: 0.8,
  dust: "#fbdfe0",
  bed: "hay",
  cloth: ["#f6a4ae", "#ffffff"],
  tail: { color: "#e08b97", widths: [7, 7, 6], length: 62, front: [134, 166, 10, -560], side: [58, 134, 176, 540] },
  head: [154, 90, 0.82],
  c: { A: "#f6b1b8", B: "#e08b97", H: "#ffd3d6", L: "#ffe3e2", F: "#c96f7c", claw: "#f6b1b8", blush: "#ee7f8b", eye: "#a65d86" },
  parts: (adult) => {
    const sw = (x: number, y: number) => `<g transform="translate(${x} ${y})"><circle r="13" fill="#fff" opacity=".75"/>
<path d="M0-13a6.5 6.5 0 0 1 0 13 6.5 6.5 0 0 0 0 13" fill="none" stroke="#c33b2e" stroke-width="3"/>
<circle r="13" fill="none" stroke="#c33b2e" stroke-width="2.6"/></g>`;
    return {
      earsFront: true,
      ears: [70, 58, `<path d="M56 74C40 60 36 42 44 28c19 3 35 14 42 28-8 2-14 8-18 20z" fill="#e08b97"/><path d="M58 62c-7-9-8-18-5-25 9 3 17 9 22 16-7 1-13 4-17 9z" fill="#f6b1b8"/>`],
      mask: `<ellipse cx="100" cy="106" rx="23" ry="16" fill="#ee929d"/>
<ellipse cx="96" cy="100" rx="11" ry="4" fill="#ffd3d6" opacity=".7"/>`,
      nose: mirror(`<ellipse cx="91" cy="107" rx="4" ry="5.5" fill="#a94f5d"/>`),
      my: 124,
      ex: 26,
      ey: 86,
      bodyS: adult ? sw(82, 132) + sw(120, 130) : "",
      chest: adult ? coin(100, 158, 13) : "",
    };
  },
});
