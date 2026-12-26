import { eyes, blush, INK, leg, mirror, mouth, shade } from "./parts";
import type { PetArt } from "./types";

// Rồng (Thìn).
export const rong: PetArt = {
  crop: "java",
  dust: "#bfe6dd",
  fly: "cloud",
  egg: ["#35a58f", "#23806f", "#e9b13b"],
  head: [152, 82, 0.8],
  make(u, adult) {
    const A = "#37a992",
      B = "#23806f",
      H = "#62c6ae",
      L = "#f8ebc0",
      G = "#ecb540",
      M = "#1f5f73",
      M2 = "#2b7c93";
    const horn = adult
      ? `<path d="M80 50C77 34 80 18 66 4c0 9-3 12-12 10 2 6 5 9 9 11-4 1-8 0-12-3 2 9 8 12 15 13 0 7 3 12 9 18z" fill="${G}"/>
<path d="M76 44c-1-10 0-20-6-29" stroke="#fff" stroke-width="2.2" opacity=".45" fill="none" stroke-linecap="round"/>`
      : `<path d="M80 48C76 38 78 27 70 17c-1 8-5 9-11 8 2 5 4 8 8 9-1 8 1 14 6 19z" fill="${G}"/>
<path d="M75 42c-1-6 0-11-3-17" stroke="#fff" stroke-width="2" opacity=".45" fill="none" stroke-linecap="round"/>`;
    const skull = `<path d="M100 40c32 0 49 19 49 45 0 27-21 43-49 43S51 112 51 85c0-26 17-45 49-45z"/>`;
    return {
      back: `${
        adult
          ? mirror(`<path d="M60 60C40 54 26 60 14 50c1 13 9 21 20 23-10 3-20 1-27-5 1 15 12 25 26 25-7 5-15 6-23 3 6 14 22 20 38 14-3 6-8 9-14 10 14 7 32 2 42-14z" fill="${M}"/>
<path d="M30 63q12 5 24 5M28 84q12 1 24-3M38 103q9-3 16-9" stroke="${M2}" stroke-width="3" fill="none" stroke-linecap="round"/>`)
          : ""
      }${mirror(`<path d="M58 72C44 66 34 70 30 80c8-1 10 2 9 8-6 0-10 4-10 11 8-3 12-1 14 5 2-1 14-8 20-12z" fill="${M}"/>
<path d="M54 80c-7-3-12-2-17 1M52 90c-6 0-10 2-14 5" stroke="${M2}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
${horn}`)}<path d="M100 26c4 7 11 9 11 20H89c0-11 7-13 11-20z" fill="${M}"/>`,
      skull: `<g fill="${A}">${skull}</g>
${shade(
  u + "a",
  skull,
  `<ellipse cx="100" cy="142" rx="62" ry="30" fill="${B}" opacity=".5"/>
<ellipse cx="82" cy="50" rx="26" ry="12" fill="${H}" opacity=".7" transform="rotate(-16 82 50)"/>`,
)}`,
      face: `<path d="M100 97c20 0 32 6 32 16 0 10-14 15-32 15s-32-5-32-15c0-10 12-16 32-16z" fill="${L}"/>
${mirror(`<path d="M68 73q9-8 19-3" stroke="${B}" stroke-width="5" stroke-linecap="round" fill="none"/>
<ellipse cx="92" cy="104" rx="2.6" ry="2" fill="${INK}"/>`)}<g data-p="whisk">${mirror(`<path d="M70 108c-14-2-22 4-27 ${adult ? 22 : 14}" stroke="${G}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`)}</g>
${eyes(89, 23)}${blush(103, 41)}${mouth(113)}<circle cx="100" cy="60" r="5.5" fill="${G}"/>
<circle cx="98.5" cy="58.5" r="1.6" fill="#fff" opacity=".8"/>
${adult ? `<path d="M92 127c1 9 4 13 8 17 4-4 7-8 8-17z" fill="${M}"/>` : ""}`,
      front: `<g data-p="tail" data-o="134 168"><path d="M132 166c26 6 44-8 40-28-2-11-14-14-20-7" fill="none" stroke="${A}" stroke-width="14" stroke-linecap="round"/>
<path d="M150 133c-9-8-9-19 0-28 1 8 6 12 14 13-2 9-7 14-14 15z" fill="${G}"/></g>
<path d="M66 178c-4-34 8-56 34-56s38 22 34 56c-1 5-6 6-12 6H78c-6 0-11-1-12-6z" fill="${A}"/>
<path d="M80 184c-4-26 4-46 20-46s24 20 20 46z" fill="${L}"/>
<path d="M80.5 158h39M79 170h42M85 147h30" stroke="${G}" stroke-width="2.4" opacity=".6"/>
${mirror(`<path d="M72 184c-9 0-13-4-12-9 1-6 8-8 15-6 7 2 9 8 8 15z" fill="${B}"/>
<path d="M71 143c-9 3-13 11-9 17 4 5 12 3 15-4" fill="${B}"/>`)}${
        adult
          ? `<circle cx="100" cy="150" r="11" fill="#fff3c4"/>
<circle cx="100" cy="150" r="11" fill="none" stroke="${G}" stroke-width="2.6"/>
<circle cx="96.5" cy="146" r="3" fill="#fff"/>`
          : ""
      }`,
      far: leg(84, 152, B, B, 1) + leg(130, 152, B, B, 3),
      side: `<g data-p="tail" data-o="70 140"><path d="M72 140C48 150 34 138 36 120c1-10 10-14 17-9" fill="none" stroke="${A}" stroke-width="14" stroke-linecap="round"/>
<path d="M52 113c-12-3-17-13-13-24 5 6 11 7 18 5 2 9 0 15-5 19z" fill="${G}"/></g>
${
  adult
    ? `<path d="M36 124C16 122 6 106 14 92c5-8 15-8 19-1" fill="none" stroke="${A}" stroke-width="11" stroke-linecap="round"/>
<path d="M34 95c-10-6-12-16-7-26 4 7 10 9 17 8 1 9-2 16-10 18z" fill="${G}"/>
<path d="M60 122C48 104 54 88 44 74c14 3 22 12 24 24 0-14 0-24 9-34 5 11 9 19 8 30 5-12 9-20 20-26-1 12 3 20 3 28 6-8 12-12 20-13-2 9-1 17 2 27z" fill="${M}"/>
<path d="M70 112c-3-8-5-14-10-20M86 108c0-10-1-16-4-24M103 106c0-9 0-14 1-21" stroke="${M2}" stroke-width="3" fill="none" stroke-linecap="round"/>`
    : `<path d="M66 116l4-14 9 9 6-14 9 11 7-13 8 13 9-11 5 15z" fill="${M}"/>`
}<path d="M60 138c0-22 20-32 48-32s50 10 50 34c0 20-18 28-50 28s-48-10-48-30z" fill="${A}"/>
<path d="M74 158c10 8 24 10 36 10 24 0 42-6 47-20-18 10-54 14-83 10z" fill="${L}"/>
<path d="M92 160l-1 7M108 160v8M124 158l2 8M140 153l4 7" stroke="${G}" stroke-width="2.4" opacity=".6"/>
<path d="M76 118c10-6 24-7 36-6" stroke="${H}" stroke-width="5" stroke-linecap="round" fill="none" opacity=".8"/>`,
      near: leg(74, 152, A, B, 0, G) + leg(142, 152, A, B, 2, G),
    };
  },
};
