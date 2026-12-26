import { mirror, stroke } from "./parts";
import { quad } from "./quad";

// Khỉ (Thân).
export const than = quad({
  crop: "sys",
  hop: 1.7,
  dust: "#e9d9c5",
  bed: "basket",
  cloth: ["#f0c04f", "#c33b2e"],
  tail: { color: "#9d6d47", widths: [10, 9, 8], length: 118, front: [134, 172, 8, -400], side: [60, 134, 190, 330] },
  head: [152, 86, 0.8],
  c: { A: "#9d6d47", B: "#724a2c", H: "#c08f66", L: "#f7d6b2", F: "#f7d6b2", claw: "#b98a62", eye: "#a5672e" },
  parts: (adult) => ({
    ears: [58, 88, `<circle cx="45" cy="87" r="19" fill="#9d6d47"/>
<circle cx="46" cy="88" r="11.5" fill="#f3b99b"/>`],
    back: `<path d="M100 48c-12-10-14-22-6-34 2 8 4 10 8 12 2-6 6-10 12-12-2 14-4 24-8 34z" fill="#724a2c"/>`,
    mask: `<path d="M100 72c9-12 24-13 33-5 9 9 8 24 1 34 2 20-14 30-34 30s-36-10-34-30c-7-10-8-25 1-34 9-8 24-7 33 5z" fill="#f7d6b2"/>`,
    nose: mirror(`<ellipse cx="96" cy="106" rx="2.2" ry="1.8" fill="#724a2c"/>`),
    my: 113,
    top: adult
      ? `<path d="M55 66q45-20 90 0" stroke="#f0c04f" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M93 58c0-10-8-12-10-6M107 58c0-10 8-12 10-6" stroke="#f0c04f" stroke-width="4.5" fill="none" stroke-linecap="round"/>`
      : "",
    chest: adult ? `<path d="M68 138q32 18 64 0l4 12q-36 18-72 0z" fill="#c33b2e"/>` : "",
  }),
});
