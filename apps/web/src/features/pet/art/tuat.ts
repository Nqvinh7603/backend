import { stroke } from "./parts";
import { quad } from "./quad";

// Chó (Tuất).
export const tuat = quad({
  crop: "sql",
  hop: 1.3,
  dust: "#f1e2cb",
  bed: "basket",
  cloth: ["#c33b2e", "#fff4e2"],
  tail: { color: "#dda055", widths: [15, 17, 9], length: 66, front: [134, 168, -16, -230], side: [60, 124, 222, 220], marks: [[0.76, 1, "#fff4e2"]] },
  head: [154, 86, 0.8],
  c: { A: "#dda055", B: "#b87a35", H: "#f0bf80", L: "#fff4e2", F: "#fff4e2", claw: "#b87a35", eye: "#8a5a2b" },
  parts: (adult) => ({
    mark: `<path d="M100 40q-14 40-4 62h8q10-22-4-62z" fill="#fff4e2"/>`,
    earsFront: true,
    ears: adult
      ? [70, 58, `<path d="M58 66L46 22c18 2 32 14 38 28z" fill="#a5672e"/>
<path d="M61 54l-6-20c9 3 16 10 19 17z" fill="#f3b99b"/>`]
      : [66, 54, `<path d="M72 48C50 40 36 52 34 78c0 14 8 20 16 14 10-8 18-22 22-44z" fill="#a5672e"/>`],
    chest: adult
      ? `<path d="M68 134q32 18 64 0l2 10q-10 6-22 8l-8 22-14-20q-14-3-24-10z" fill="#c33b2e"/>
<circle cx="101" cy="152" r="5" fill="#f0c04f"/>`
      : "",
    overS: adult ? `<path d="M132 108q-8 28 6 52" stroke="#c33b2e" stroke-width="9" fill="none" stroke-linecap="round"/>` : "",
  }),
});
