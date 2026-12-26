import { coin, mirror, stroke } from "./parts";
import { quad } from "./quad";

// Heo (Hợi).
export const hoi = quad({
  crop: "sys",
  slow: 0.8,
  dust: "#fbdfe0",
  egg: ["#f4a9b1", "#d97f8b", "#f0c04f"],
  head: [154, 90, 0.82],
  c: { A: "#f6b1b8", B: "#e08b97", H: "#ffd3d6", L: "#ffe3e2", F: "#c96f7c", claw: "#f6b1b8", blush: "#ee7f8b" },
  parts: (adult) => {
    const sw = (x: number, y: number) => `<g transform="translate(${x} ${y})"><circle r="13" fill="#fff" opacity=".75"/>
<path d="M0-13a6.5 6.5 0 0 1 0 13 6.5 6.5 0 0 0 0 13" fill="none" stroke="#c33b2e" stroke-width="3"/>
<circle r="13" fill="none" stroke="#c33b2e" stroke-width="2.6"/></g>`;
    return {
      top: mirror(`<path d="M56 74C42 58 40 40 48 30c18 4 32 14 38 26-8 2-14 8-18 20z" fill="#e08b97"/>`),
      mask: `<ellipse cx="100" cy="106" rx="23" ry="16" fill="#ee929d"/>
<ellipse cx="96" cy="100" rx="11" ry="4" fill="#ffd3d6" opacity=".7"/>`,
      nose: mirror(`<ellipse cx="91" cy="107" rx="4" ry="5.5" fill="#a94f5d"/>`),
      my: 124,
      ex: 26,
      ey: 86,
      tailF: stroke("#e08b97", 6, "M134 168c14 4 20-6 14-12s-14 2-6 8 26 0 26-14"),
      tailS: stroke("#e08b97", 6, "M62 134c-14 4-20-6-14-12s14 2 6 8-26 0-24-14"),
      bodyS: adult ? sw(82, 132) + sw(120, 130) : "",
      chest: adult ? coin(100, 158, 13) : "",
    };
  },
});
