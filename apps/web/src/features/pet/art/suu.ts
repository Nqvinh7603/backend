import { BELL, collar, mirror, stroke, TAIL_FRONT, TAIL_SIDE } from "./parts";
import { quad } from "./quad";

// Trâu (Sửu).
export const suu = quad({
  crop: "java",
  slow: 0.7,
  dust: "#e6dccb",
  egg: ["#66727f", "#434d5a", "#ead9b5"],
  head: [156, 90, 0.8],
  c: { A: "#66727f", B: "#454f5b", H: "#8894a1", L: "#c9b3a4", F: "#353d47", claw: "#8b97a3" },
  parts: (adult) => ({
    back: mirror(`<path d="M62 60C${adult ? "30 62 10 44 14 12c10 22 28 30 56 32" : "40 60 26 48 28 28c8 14 22 18 42 20"}z" fill="#ead9b5"/>
<path d="M${adult ? "30 47q-9-9-12-20" : "38 48q-5-4-7-10"}" stroke="#c4ab7c" stroke-width="3" fill="none" stroke-linecap="round"/>
<path d="M58 72c-14-6-26-4-32 6 10 8 22 8 34 4z" fill="#454f5b"/>`),
    top: `<path d="M82 46q8-14 18-14t18 14q-8 10-18 8t-18-8z" fill="#353d47"/>`,
    mask: `<path d="M100 96c24 0 36 8 36 20 0 13-16 19-36 19s-36-6-36-19c0-12 12-20 36-20z" fill="#d9bcae"/>`,
    nose:
      mirror(`<ellipse cx="88" cy="108" rx="4.6" ry="3.6" fill="#6b4c44"/>`) +
      (adult ? `<path d="M92 112q8 14 16 0" stroke="#f0c04f" stroke-width="3.6" fill="none" stroke-linecap="round"/>` : ""),
    my: 121,
    tailF: stroke("#66727f", 7, TAIL_FRONT) + `<path d="M170 144c-10-8-10-20 0-28 10 8 10 20 0 28z" fill="#353d47"/>`,
    tailS: stroke("#66727f", 7, TAIL_SIDE) + `<path d="M38 108c-10-8-12-20-3-30 11 8 13 20 3 30z" fill="#353d47"/>`,
    chest: adult ? collar("#b07a45", BELL) : "",
  }),
});
