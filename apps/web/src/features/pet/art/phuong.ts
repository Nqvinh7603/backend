import { eyes, blush, mirror, shade } from "./parts";
import type { PetArt } from "./types";

// Phượng.
export const phuong: PetArt = {
  crop: "sys",
  dust: "#ffe0b0",
  fly: "wing",
  egg: ["#d9435b", "#a92c4b", "#f9c64a"],
  head: [142, 94, 0.76],
  make(u, adult) {
    const A = "#dd4a60",
      B = "#a92c4b",
      H = "#f07a83",
      O = "#f68f42",
      Y = "#fbcb55",
      W = "#fff0d6",
      T = "#2f8f9d";
    const fea = (
      rot: number,
      c: string,
      l: number,
      x = 100,
      y = 158,
    ) => `<g transform="rotate(${rot} ${x} ${y})"><path d="M${x} ${y}C${x - 14} ${y - l * 0.5} ${x - 10} ${y - l} ${x} ${y - 10 - l}C${x + 10} ${y - l} ${x + 14} ${y - l * 0.5} ${x} ${y}z" fill="${c}"/>
<path d="M${x} ${y - 6}V${y - l + 14}" stroke="#fff" stroke-width="1.8" opacity=".35"/>
<circle cx="${x}" cy="${y + 8 - l}" r="6.5" fill="${Y}"/>
<circle cx="${x}" cy="${y + 8 - l}" r="3.2" fill="${T}"/></g>`;
    const skull = `<path d="M100 38c30 0 46 19 46 45 0 27-19 43-46 43S54 110 54 83c0-26 16-45 46-45z"/>`,
      k = adult ? 1.35 : 1;
    return {
      back: "",
      skull: `<g data-p="tuft"><path d="M96 46C82 40 74 28 78 14c12 4 21 16 22 30z" fill="${O}"/>
<path d="M104 46c14-6 22-18 18-32-12 4-21 16-22 30z" fill="${O}"/>
${adult ? `<path d="M92 44C70 40 60 30 60 16c14 2 28 12 34 26zM108 44c22-4 32-14 32-28-14 2-28 12-34 26z" fill="${A}"/>` : ""}<path d="M100 46c-9-12-9-28 0-40 9 12 9 28 0 40z" fill="${Y}"/>
<circle cx="100" cy="19" r="4.2" fill="${T}"/></g>
<g fill="${A}">${skull}</g>
${shade(
  u + "a",
  skull,
  `<ellipse cx="100" cy="142" rx="60" ry="30" fill="${B}" opacity=".45"/>
<ellipse cx="78" cy="50" rx="20" ry="8" fill="${H}" opacity=".9" transform="rotate(-24 78 50)"/>`,
)}`,
      face: `<path d="M100 70c8-10 20-13 29-7 9 7 10 24 3 37-6 11-18 18-32 18s-26-7-32-18c-7-13-6-30 3-37 9-6 21-3 29 7z" fill="${W}"/>
${eyes(87, 21)}${blush(102, 33)}<path d="M89 98c3-4 7-6 11-6s8 2 11 6c-3 7-7 11-11 11s-8-4-11-11z" fill="${Y}"/>
<path data-p="smile" d="M89 98q11 5 22 0" stroke="${O}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<path data-p="yum" display="none" d="M90 99h20c-2 8-6 15-10 15s-8-7-10-15z" fill="#7a1f2b"/>`,
      front: `<g data-p="tail" data-o="100 160">${fea(-84, O, 64 * k)}${fea(84, O, 64 * k)}${fea(-62, A, 70 * k)}${fea(62, A, 70 * k)}${adult ? fea(-40, Y, 84) + fea(40, Y, 84) : ""}</g>
<path d="M88 176v8M112 176v8M83 185h10M107 185h10" stroke="${O}" stroke-width="4" stroke-linecap="round"/>
<path d="M61 150c0-22 15-36 39-36s39 14 39 36c0 20-16 31-39 31s-39-11-39-31z" fill="${A}"/>
<path d="M100 130c16 0 25 10 25 25s-10 25-25 25-25-10-25-25 9-25 25-25z" fill="${W}"/>
<path d="M88 150q4 5 8 0M104 150q4 5 8 0M96 161q4 5 8 0" stroke="${O}" stroke-width="2.6" stroke-linecap="round" fill="none"/>
${mirror(`<path d="M66 134c-14 2-24 12-26 28 5-1 8-3 10-5 0 6 1 9 3 12 5-2 8-5 9-8 2 4 4 6 7 7 6-10 6-24-3-34z" fill="${B}"/>
<path d="M62 143c-6 3-10 7-12 14M65 150c-3 3-5 7-5 11" stroke="${O}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`)}`,
      far: `<g data-p="wingB" data-o="112 126"><path d="M96 126c-8-26-26-38-48-40 4 10 8 15 14 18-6 0-10 0-14-2 6 14 18 26 40 32z" fill="${B}"/></g>`,
      side: `<g data-p="tail" data-o="78 146">${fea(-96, O, 66 * k, 84, 148)}${fea(-78, A, 72 * k, 84, 146)}${fea(-60, O, 62 * k, 84, 144)}${adult ? fea(-112, Y, 84, 84, 150) + fea(-44, Y, 72, 84, 142) : ""}</g>
<g stroke="${O}" stroke-width="4.5" stroke-linecap="round" fill="none"><g data-p="leg" data-i="0" data-x="104" data-y="166"><path d="M104 164v19h9M104 183h-5"/></g>
<g data-p="leg" data-i="1" data-x="120" data-y="166"><path d="M120 164v19h9M120 183h-5"/></g></g>
<path d="M122 124c0-10 6-20 18-22l14 24z" fill="${B}"/>
<path d="M70 146c4-22 22-32 44-32 24 0 38 14 38 30 0 18-16 27-38 27-20 0-34-9-44-25z" fill="${A}"/>
<path d="M150 134c5 22-8 36-34 37-10 0-18-2-26-7 24-2 48-10 60-30z" fill="${W}"/>`,
      near: `<g data-p="wing" data-o="122 132"><path d="M126 128c-6-10-22-14-38-10-14 3-24 12-30 24 7 1 12 0 16-2-1 5-1 8 0 12 7-1 12-4 16-7 1 4 3 7 6 9 16-4 28-14 30-26z" fill="${B}"/>
<path d="M110 128c-12 0-22 4-30 11M112 136c-8 1-14 4-18 9" stroke="${O}" stroke-width="2.8" stroke-linecap="round" fill="none"/></g>`,
    };
  },
};
