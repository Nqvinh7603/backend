import { BELL, collar, mirror } from "./parts";
import { quad } from "./quad";

// Ngựa (Ngọ).
export const ngo = quad({
  crop: "java",
  hop: 1.4,
  quick: 1.5,
  dust: "#ecdcc9",
  egg: ["#b9743f", "#5a3222", "#f8ead2"],
  head: [158, 78, 0.78],
  c: { A: "#bd7843", B: "#8f5429", H: "#d99a66", L: "#f3dcc0", F: "#4a2b20", claw: "#8f5429" },
  parts: (adult) => ({
    back:
      mirror(`<path d="M66 62C54 48 54 30 62 18c14 8 20 22 20 34z" fill="#bd7843"/>
<path d="M67 50c-5-8-5-16-3-22 7 6 10 14 10 21z" fill="#f0bfa0"/>`) +
      (adult ? `<path d="M60 50C36 62 30 90 38 124c6-6 8-10 9-16 4 10 4 18 2 28 14-8 18-24 16-40z" fill="#5a3222"/>` : ""),
    mark: `<path d="M94 44h12l6 60H88z" fill="#f8ead2"/>`,
    top: `<path d="M74 58C76 34 96 22 122 30c-8 4-10 8-9 12 6 0 10 2 13 6-12-2-20 0-26 8-6-4-16-4-26 2z" fill="#5a3222"/>`,
    mask: `<path d="M100 94c22 0 33 9 33 22 0 14-15 21-33 21s-33-7-33-21c0-13 11-22 33-22z" fill="#f3dcc0"/>`,
    nose: mirror(`<ellipse cx="88" cy="108" rx="3.6" ry="4.4" fill="#7a4a35"/>`),
    my: 121,
    tailF: `<path d="M132 164c18-14 42-10 46 16-8-4-14-4-18-2 2 4 2 6 0 8-12 0-24-6-28-14z" fill="#5a3222"/>`,
    tailS: `<path d="M70 118C48 108 26 122 22 164c8-2 12-6 15-11 0 6-1 10-3 14 18-4 30-20 36-34z" fill="#5a3222"/>`,
    bodyS: adult
      ? `<path d="M88 98h36l4 42q-22 8-44 0z" fill="#c33b2e"/>
<path d="M85 134q20 8 42 0" stroke="#f0c04f" stroke-width="4" fill="none"/>`
      : "",
    chest: adult ? collar("#c33b2e", BELL) : "",
  }),
});
