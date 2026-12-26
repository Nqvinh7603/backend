import { eyes, blush, INK, mirror, mouth, shade } from "./parts";
import type { PetArt } from "./types";

// Rắn (Tỵ): thân đi ngang là một đường sóng, máy chạy (engine) uốn khi bò.
export const ran: PetArt = {
  crop: "sys",
  slow: 0.9,
  dust: "#d9ecd0",
  egg: ["#7fbf63", "#4f8f46", "#f6d565"],
  head: [172, 104, 0.62],
  make(u, adult) {
    const A = "#83c266",
      B = "#4f8f46",
      H = "#b3e092",
      L = "#fbf3c9",
      Y = "#f6d565",
      skull = `<path d="M100 46c34 0 52 18 52 40 0 24-22 38-52 38S48 110 48 86c0-22 18-40 52-40z"/>`,
      coil = (y: number, w: number, h: number) => `<ellipse cx="100" cy="${y}" rx="${w}" ry="${h}" fill="${A}"/>
<path d="M${100 - w * 0.8} ${y + h * 0.45}q${w * 0.8} ${h * 0.7} ${w * 1.6} 0" stroke="${L}" stroke-width="6" fill="none" stroke-linecap="round"/>
<path d="M${100 - w * 0.6} ${y - h * 0.3}h.1M${100 - w * 0.2} ${y - h * 0.1}h.1M${100 + w * 0.2} ${y - h * 0.1}h.1M${100 + w * 0.6} ${y - h * 0.3}h.1" stroke="${adult ? Y : B}" stroke-width="9" stroke-linecap="round"/>`;
    return {
      back: adult
        ? mirror(`<path d="M66 62C40 60 28 80 34 106c4 14 16 22 32 22z" fill="${B}"/>
<path d="M58 72c-12 2-18 14-15 30" stroke="${Y}" stroke-width="5" fill="none" stroke-linecap="round"/>`)
        : "",
      skull: `<g fill="${A}">${skull}</g>
${shade(
  u + "a",
  skull,
  `<ellipse cx="100" cy="142" rx="60" ry="30" fill="${B}" opacity=".45"/>
<ellipse cx="78" cy="58" rx="22" ry="8" fill="${H}" opacity=".9" transform="rotate(-16 78 58)"/>`,
)}<path d="M100 50l9 10-9 10-9-10z" fill="${adult ? "#e0566a" : B}"/>
${adult ? `<path d="M82 46l4-18 9 10 5-16 5 16 9-10 4 18q-18-6-36 0z" fill="${Y}"/>` : ""}`,
      face: `<path d="M100 98c20 0 32 5 32 13s-14 13-32 13-32-5-32-13 12-13 32-13z" fill="${L}"/>
${eyes(86, 25)}${blush(102, 42)}${mirror(`<circle cx="95" cy="102" r="1.7" fill="${INK}"/>`)}${mouth(109)}<path data-p="whisk" d="M100 116v12M100 128l-5 7M100 128l5 7" stroke="#e0566a" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      front: `<g data-p="tail" data-o="140 172"><path d="M136 174c22 6 36-4 36-22" stroke="${A}" stroke-width="10" fill="none" stroke-linecap="round"/></g>
${coil(170, 54, 15)}${coil(149, 42, 14)}<path d="M80 146c-2-16 6-26 20-26s22 10 20 26z" fill="${A}"/>
<path d="M89 148c-1-12 4-20 11-20s12 8 11 20z" fill="${L}"/>`,
      far: "",
      side: `<path data-p="snake" fill="none" stroke="${A}" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>
<path data-p="snake" fill="none" stroke="${adult ? Y : B}" stroke-width="9" stroke-linecap="round" stroke-dasharray=".1 21"/>`,
      near: "",
    };
  },
};
