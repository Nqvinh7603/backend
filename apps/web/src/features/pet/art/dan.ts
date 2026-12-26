import { mirror, nose, stroke, TAIL_FRONT, TAIL_SIDE, whiskers } from "./parts";
import { quad } from "./quad";

// Hổ (Dần).
export const dan = quad({
  crop: "java",
  hop: 1.3,
  dust: "#fbe3c0",
  egg: ["#f2a445", "#3a2a24", "#fff3dc"],
  head: [154, 86, 0.82],
  c: { A: "#f2a445", B: "#cf7d26", H: "#ffc77d", L: "#fff3dc", F: "#fff3dc", claw: "#cf7d26" },
  parts: (adult) => {
    const S = "#3a2a24",
      s = (d: string, w = 6) => `<path d="${d}" stroke="${S}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
    return {
      back: mirror(`${adult ? `<path d="M56 78C38 80 32 92 24 94c4 8 10 8 14 8-3 5-8 8-12 9 8 8 18 6 24 3-1 5-3 8-6 11 12 2 22-4 28-12z" fill="#fff3dc"/>` : ""}<circle cx="60" cy="50" r="17" fill="#f2a445"/>
<circle cx="60" cy="51" r="9" fill="${S}"/>`),
      mark: s("M88 52h24M91 61h18M100 50v20", 5) + mirror(s("M50 84l13 3M52 97l12 0") + (adult ? s("M60 66l10 5") : "")),
      nose: nose("#e0787a"),
      over: whiskers("#cf9a5a"),
      tailF: stroke("#f2a445", 13, TAIL_FRONT) + s("M160 163l-7-10M172 148l-13-3", 5) + stroke(S, 13, "M170 142v-3"),
      tailS: stroke("#f2a445", 13, TAIL_SIDE) + s("M50 140l3-12M38 126l13-3", 5) + stroke(S, 13, "M38 106v-3"),
      bodyF: mirror(s("M62 146l13 3M62 158l11 1")),
      bodyS: s("M84 100v20M102 100v24M120 100v20") + (adult ? s("M70 108l4 14M136 104l-2 16") : ""),
    };
  },
});
