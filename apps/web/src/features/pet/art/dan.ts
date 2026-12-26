import { mirror, nose, stroke, whiskers } from "./parts";
import { quad } from "./quad";

// Hổ (Dần).
export const dan = quad({
  crop: "java",
  hop: 1.3,
  dust: "#fbe3c0",
  bed: "basket",
  cloth: ["#35715f", "#f6d565"],
  skull: "cheeks",
  tail: { color: "#f2a445", widths: [14, 14, 13], length: 82, front: [132, 172, 4, -150], side: [60, 134, 186, 112], marks: [[0.32, 0.42, "#3a2a24"], [0.56, 0.66, "#3a2a24"], [0.82, 1, "#3a2a24"]] },
  head: [154, 86, 0.82],
  c: { A: "#f2a445", B: "#cf7d26", H: "#ffc77d", L: "#fff3dc", F: "#fff3dc", claw: "#cf7d26", eye: "#c98a2b" },
  parts: (adult) => {
    const S = "#3a2a24",
      s = (d: string, w = 6) => `<path d="${d}" stroke="${S}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
    return {
      back: adult ? mirror(`<path d="M56 78C38 80 32 92 24 94c4 8 10 8 14 8-3 5-8 8-12 9 8 8 18 6 24 3-1 5-3 8-6 11 12 2 22-4 28-12z" fill="#fff3dc"/>`) : "",
      ears: [68, 60, `<circle cx="59" cy="50" r="18" fill="#f2a445"/>
<circle cx="60" cy="52" r="10.5" fill="${S}"/><circle cx="62" cy="55" r="6" fill="#fff3dc"/>`],
      mark: s("M88 52h24M91 61h18M100 50v20", 5) + mirror(s("M50 84l13 3M52 97l12 0") + (adult ? s("M60 66l10 5") : "")),
      nose: nose("#e0787a"),
      over: whiskers("#cf9a5a"),
      bodyF: mirror(s("M66 138l9 5M63 150l10 3")),
      bodyS: s("M84 100v20M102 100v24M120 100v20") + (adult ? s("M70 108l4 14M136 104l-2 16") : ""),
    };
  },
});
