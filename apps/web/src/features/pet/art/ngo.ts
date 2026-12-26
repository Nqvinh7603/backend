import { BELL, collar, mirror } from "./parts";
import { quad } from "./quad";

// Ngựa (Ngọ).
export const ngo = quad({
  crop: "java",
  hop: 1.4,
  quick: 1.5,
  dust: "#ecdcc9",
  bed: "hay",
  cloth: ["#2f6f8f", "#f8ead2"],
  skull: "long",
  tail: { color: "#5a3222", widths: [9, 25, 3], length: 62, front: [134, 160, -28, 92], side: [58, 124, 200, -84] },
  head: [158, 78, 0.78],
  c: { A: "#bd7843", B: "#8f5429", H: "#d99a66", L: "#f3dcc0", F: "#4a2b20", claw: "#8f5429", eye: "#a5672e" },
  parts: (adult) => ({
    back:
      (adult ? `<path d="M60 50C36 62 30 90 38 124c6-6 8-10 9-16 4 10 4 18 2 28 14-8 18-24 16-40z" fill="#5a3222"/>` : ""),
    ears: [74, 56, `<path d="M66 62C54 48 54 30 62 18c14 8 20 22 20 34z" fill="#bd7843"/>
<path d="M67 50c-5-8-5-16-3-22 7 6 10 14 10 21z" fill="#f0bfa0"/>`],
    mark: `<path d="M94 44h12l6 60H88z" fill="#f8ead2"/>`,
    top: `<path d="M74 58C76 34 96 22 122 30c-8 4-10 8-9 12 6 0 10 2 13 6-12-2-20 0-26 8-6-4-16-4-26 2z" fill="#5a3222"/>`,
    mask: `<path d="M100 94c22 0 33 9 33 22 0 14-15 21-33 21s-33-7-33-21c0-13 11-22 33-22z" fill="#f3dcc0"/>`,
    nose: mirror(`<ellipse cx="88" cy="108" rx="3.6" ry="4.4" fill="#7a4a35"/>`),
    my: 121,
    bodyS: adult
      ? `<path d="M88 98h36l4 42q-22 8-44 0z" fill="#c33b2e"/>
<path d="M85 134q20 8 42 0" stroke="#f0c04f" stroke-width="4" fill="none"/>`
      : "",
    chest: adult ? collar("#c33b2e", BELL) : "",
  }),
});
