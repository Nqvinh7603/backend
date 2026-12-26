import { coin, collar, nose, stroke, whiskers } from "./parts";
import { quad } from "./quad";

// Chuột (Tý).
export const ty = quad({
  crop: "sql",
  dust: "#e3e6ec",
  bed: "basket",
  cloth: ["#f0c04f", "#fff6dc"],
  tail: { color: "#eba3a0", widths: [8, 6, 3.5], length: 104, front: [134, 173, 8, -235], side: [60, 144, 185, 150] },
  head: [154, 88, 0.8],
  c: { A: "#9fabbc", B: "#73818f", H: "#c3ccd8", L: "#f6f0ea", F: "#f0a9a6", claw: "#c97c7c", eye: "#8a6bb0" },
  parts: (adult) => ({
    ears: [70, 66, `<circle cx="52" cy="48" r="28" fill="#8795a7"/>
<circle cx="54" cy="50" r="18.5" fill="#f4b6b3"/>
<path d="M44 44c2-6 7-9 13-8" stroke="#fbd3d0" stroke-width="4" stroke-linecap="round" fill="none"/>`],
    nose: nose("#e0787a"),
    over: `<path d="M95 119h10v8q-5 3-10 0z" fill="#fff" stroke="#c9ccd4" stroke-width="1.2"/>
<path d="M100 119v9" stroke="#c9ccd4" stroke-width="1.2"/>
${whiskers("#73818f")}`,
    chest: adult ? collar("#b9402a", coin(100, 151, 12)) : "",
    overS: adult
      ? `<path d="M134 110q-7 28 5 50" stroke="#b9402a" stroke-width="7" fill="none" stroke-linecap="round"/>
${coin(140, 162, 9)}`
      : "",
  }),
});
