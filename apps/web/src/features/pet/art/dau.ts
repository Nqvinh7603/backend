import { eyes, blush, mirror, shade } from "./parts";
import type { PetArt } from "./types";

// Gà (Dậu).
export const dau: PetArt = {
  crop: "spring",
  hop: 1.2,
  dust: "#f7e3bd",
  egg: ["#f4b860", "#c33b2e", "#24705f"],
  head: [146, 88, 0.72],
  make(u, adult) {
    const A = "#f0a94c",
      B = "#c9772a",
      H = "#ffd089",
      W = "#fff1d8",
      R = "#d6402f",
      T = "#24705f",
      T2 = "#1d4f5f",
      Y = "#f6c544",
      skull = `<path d="M100 42c30 0 45 18 45 43 0 26-19 42-45 42S55 111 55 85c0-25 15-43 45-43z"/>`,
      pl = (d: string, c: string, w: number) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
    return {
      back: "",
      skull: `<g data-p="tuft"><path d="M${adult ? "74 52C66 34 72 22 82 26c0-14 12-18 18-6 6-12 18-8 18 6 10-4 16 8 8 26" : "84 50C78 38 84 30 91 34c1-10 10-12 13-2 7-4 12 4 10 16"}z" fill="${R}"/></g>
<g fill="${A}">${skull}</g>
${shade(
  u + "a",
  skull,
  `<ellipse cx="100" cy="142" rx="60" ry="30" fill="${B}" opacity=".4"/>
<ellipse cx="78" cy="55" rx="20" ry="8" fill="${H}" opacity=".9" transform="rotate(-24 78 55)"/>`,
)}`,
      face: `${eyes(86, 24)}${blush(101, 38)}${mirror(`<path d="M94 112c-10 2-12 ${adult ? 20 : 12}-4 ${adult ? 22 : 14} 6-2 8-10 6-18z" fill="${R}"/>`)}<path d="M85 98c4-6 9-8 15-8s11 2 15 8c-4 8-9 12-15 12s-11-4-15-12z" fill="${Y}"/>
<path data-p="smile" d="M85 98q15 6 30 0" stroke="#d98a1e" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<path data-p="yum" display="none" d="M86 99h28c-2 12-8 20-14 20s-12-8-14-20z" fill="#7a1f2b"/>`,
      front: `<g data-p="tail" data-o="120 160">${pl("M128 160c30-4 46-24 42-52", T, 12)}${pl("M128 164c26 2 48-10 52-32", T2, 11)}${adult ? pl("M126 156c22-12 32-36 22-62", R, 11) : ""}</g>
<path d="M86 176v8M114 176v8M79 185h13M108 185h13" stroke="${Y}" stroke-width="4.5" stroke-linecap="round"/>
<path d="M61 150c0-22 15-36 39-36s39 14 39 36c0 20-16 31-39 31s-39-11-39-31z" fill="${A}"/>
<path d="M100 132c14 0 23 10 23 24s-9 24-23 24-23-10-23-24 9-24 23-24z" fill="${W}"/>
${mirror(`<path d="M66 136c-12 4-18 16-15 32 10 1 20-6 23-16 1-8-2-14-8-16z" fill="${adult ? R : B}"/>`)}`,
      far: `<g data-p="wingB" data-o="112 126"><path d="M96 126c-8-22-24-32-44-32 6 18 20 32 42 36z" fill="${B}"/></g>`,
      side: `<g data-p="tail" data-o="78 146">${pl("M80 144C56 140 36 120 42 88", T, 13)}${pl("M80 150C50 150 26 132 26 104", T2, 12)}${pl("M82 138C66 126 56 104 66 80", adult ? R : T, 12)}${adult ? pl("M80 154C48 162 22 150 16 126", T, 10) : ""}</g>
<g stroke="${Y}" stroke-width="5" stroke-linecap="round" fill="none"><g data-p="leg" data-i="0" data-x="104" data-y="166"><path d="M104 164v19h10M104 183h-6"/></g>
<g data-p="leg" data-i="1" data-x="120" data-y="166"><path d="M120 164v19h10M120 183h-6"/></g></g>
<path d="M70 142c4-20 22-30 44-30 24 0 40 14 40 31 0 18-16 27-40 27-20 0-34-10-44-28z" fill="${A}"/>
<path d="M152 134c4 22-8 35-34 36-10 0-18-2-26-7 24-2 48-9 60-29z" fill="${W}"/>`,
      near: `<g data-p="wing" data-o="122 132"><path d="M126 130c-8-10-24-12-40-6-10 4-16 12-18 22 16 10 48 8 58-16z" fill="${adult ? R : B}"/>
<path d="M112 130c-12 0-20 4-26 10" stroke="${Y}" stroke-width="3" fill="none" stroke-linecap="round"/></g>`,
    };
  },
};
