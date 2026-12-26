import { curl, eyes, blush, leg, mirror, mouth, shade } from "./parts";
import type { PetArt } from "./types";

// Lân.
export const lan: PetArt = {
  crop: "spring",
  dust: "#fbdcc9",
  hop: 1.35,
  egg: ["#e4603f", "#b9402a", "#f3b73e"],
  head: [154, 86, 0.8],
  make(u, adult) {
    const A = "#e8653f",
      B = "#bb432b",
      H = "#f58a63",
      G = "#f6bd45",
      W = "#fff3dc",
      c = (x: number, y: number, r: number) => curl(x, y, r, G, B);
    const skull = `<path d="M100 48c31 0 47 16 47 40 0 26-20 41-47 41s-47-15-47-41c0-24 16-40 47-40z"/>`;
    return {
      back: `${mirror(
        (adult ? c(38, 82, 13) + c(34, 104, 12) + c(42, 125, 12) : "") +
          c(50, 70, 14) +
          c(43, 92, 14) +
          c(50, 113, 13) +
          c(66, 126, 11) +
          `<path d="M66 56c-12-4-18-13-16-24 9 2 20 6 26 16z" fill="${A}"/>
<path d="M65 50c-6-3-9-7-9-12 6 1 11 4 14 8z" fill="#f9ac94"/>`,
      )}${c(82, 46, 11)}${c(118, 46, 11)}${adult ? c(68, 40, 10) + c(132, 40, 10) : ""}`,
      skull: `<g fill="${A}">${skull}</g>
${shade(
  u + "a",
  skull,
  `<ellipse cx="100" cy="144" rx="60" ry="30" fill="${B}" opacity=".45"/>
<ellipse cx="78" cy="60" rx="22" ry="9" fill="${H}" opacity=".85" transform="rotate(-20 78 60)"/>`,
)}<path d="M91 56c0-16 3-28 9-${adult ? 46 : 36} 6 ${adult ? 18 : 8} 9 20 9 ${adult ? 46 : 36}q-9 5-18 0z" fill="#f9dc9a"/>
<path d="M92 47l15-4M94 36l11-3" stroke="${B}" stroke-width="2.6" stroke-linecap="round"/>`,
      face: `<path d="M100 97c20 0 32 6 32 17 0 12-15 19-32 19s-32-7-32-19c0-11 12-17 32-17z" fill="${W}"/>
${mirror(`<path d="M90 76C84 66 70 64 62 72c7 0 9 3 12 7 5-3 11-4 16-3z" fill="${G}"/>`)}${eyes(91, 22)}${blush(106, 40, "#ffb199")}<path d="M91 103c0-4 4-5.5 9-5.5s9 1.5 9 5.5-5 7-9 7-9-3-9-7z" fill="${B}"/>
<ellipse cx="97" cy="101" rx="2.6" ry="1.4" fill="#fff" opacity=".6"/>
${mouth(114)}`,
      front: `<g data-p="tail" data-o="134 168">${c(147, 154, 13)}${c(161, 138, 12)}${c(152, 122, 9)}</g>
<path d="M64 178c-3-34 10-54 36-54s39 20 36 54c-1 5-6 6-12 6H76c-6 0-11-1-12-6z" fill="${A}"/>
<path d="M82 184c-3-22 4-38 18-38s21 16 18 38z" fill="${W}"/>
${mirror(`<path d="M74 184c-10 0-15-4-14-10 1-7 9-9 16-7 8 2 10 9 9 17z" fill="${G}"/>
<path d="M66 184v-5M73 184v-5" stroke="${B}" stroke-width="2.2" stroke-linecap="round"/>`)}${
        adult
          ? `<path d="M72 134q28 16 56 0" stroke="${B}" stroke-width="6" fill="none" stroke-linecap="round"/>
<circle cx="100" cy="146" r="8" fill="${G}"/>
<path d="M100 146v5M94 145h12" stroke="${B}" stroke-width="2.2" stroke-linecap="round"/>`
          : ""
      }`,
      far: leg(84, 152, B, "#d99a2b", 1) + leg(130, 152, B, "#d99a2b", 3),
      side: `<g data-p="tail" data-o="66 132">${c(52, 128, 14)}${c(37, 116, 13)}${c(42, 98, 11)}${c(56, 108, 9)}</g>
<path d="M58 138c0-22 20-33 48-33s52 11 52 34c0 20-18 29-52 29s-48-10-48-30z" fill="${A}"/>
<path d="M80 160c10 7 20 8 30 8 22 0 38-5 45-16-18 7-50 11-75 8z" fill="${W}"/>
<path d="M76 118c10-6 22-7 34-6" stroke="${H}" stroke-width="5" stroke-linecap="round" fill="none"/>
${c(118, 110, 8)}${c(104, 107, 7)}${adult ? `<path d="M134 112q-6 26 6 48" stroke="${B}" stroke-width="6" fill="none" stroke-linecap="round"/>` : ""}`,
      near: leg(74, 152, A, G, 0, B) + leg(142, 152, A, G, 2, B) + (adult ? c(70, 146, 11) + c(84, 152, 9) + c(136, 150, 9) + c(147, 142, 10) : ""),
    };
  },
};
