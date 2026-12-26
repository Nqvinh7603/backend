import { curl, mirror, nose } from "./parts";
import { quad } from "./quad";

// Lân.
const B = "#bb432b";
const G = "#f6bd45";
const lock = (x: number, y: number, r: number) => curl(x, y, r, G, B);

export const lan = quad({
  crop: "spring",
  dust: "#fbdcc9",
  hop: 1.35,
  bed: "basket",
  cloth: ["#c33b2e", "#f6c544"],
  head: [154, 88, 0.8],
  c: { A: "#e8653f", B, H: "#f9956f", L: "#fff3dc", F: G, claw: B, blush: "#ffb199", eye: "#d8862b" },
  parts: (adult) => ({
    back: `${mirror(
      (adult ? lock(36, 80, 14) + lock(32, 103, 13) + lock(41, 124, 13) : "") + lock(49, 68, 14) + lock(42, 91, 14) + lock(50, 113, 13) + lock(66, 127, 11),
    )}${lock(80, 44, 12)}${lock(120, 44, 12)}${adult ? lock(65, 48, 13) + lock(135, 48, 13) : ""}`,
    ears: [66, 56, `<path d="M70 62c-16-4-26-16-26-32 14 2 27 10 34 24z" fill="#e8653f"/><path d="M66 54c-8-4-13-10-14-17 9 3 16 7 20 14z" fill="#f9ac94"/>`],
    top: `<path d="M90 56c0-18 4-32 10-${adult ? "52 6 20 10 34 10 52" : "38 6 10 10 20 10 38"}q-10 6-20 0z" fill="#f9dc9a"/><path d="M91 47l17-4M94 34l12-3" stroke="${B}" stroke-width="2.6" stroke-linecap="round" opacity=".7"/>${lock(88, 57, 7)}${lock(112, 57, 7)}`,
    nose: `${mirror(`<path d="M90 76C84 66 70 64 62 72c7 0 9 3 12 7 5-3 11-4 16-3z" fill="${G}"/>`)}${nose(B)}`,
    ex: 22,
    ey: 91,
    underF: `<g data-p="tail" data-o="132 170">${lock(143, 160, 14)}${lock(160, 146, 14)}${lock(164, 126, 12)}${lock(152, 114, 9)}</g>`,
    underS: `<g data-p="tail" data-o="62 136">${lock(50, 130, 14)}${lock(34, 118, 14)}${lock(30, 99, 12)}${lock(43, 88, 10)}</g>`,
    overS: `${lock(78, 110, 9)}${lock(94, 106, 10)}${lock(111, 108, 9)}${lock(126, 106, 9)}${adult ? `<path d="M136 112q-6 26 5 48" stroke="${B}" stroke-width="6" fill="none" stroke-linecap="round"/>` : ""}`,
    chest: adult
      ? `<path d="M71 135q29 16 58 0" stroke="${B}" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="100" cy="148" r="8" fill="${G}"/><path d="M100 148v5M94 147h12" stroke="${B}" stroke-width="2.2" stroke-linecap="round"/>`
      : "",
  }),
});
