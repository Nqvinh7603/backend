import { blush, eyes, INK, mirror, mouth, shade } from "./parts";
import { snakeShape } from "./tail";
import type { PetArt } from "./types";

// Rắn (Tỵ): đi ngang thì cả thân là một đường sóng, máy chạy (run/rig.ts) uốn khi trườn.
const A = "#83c266";
const B = "#4f8f46";
const L = "#fbf3c9";
const Y = "#f6d565";
const SKULL = `<path d="M100 46c34 0 53 18 53 41 0 25-22 42-53 42S47 112 47 87c0-23 19-41 53-41z"/>`;

export const ran: PetArt = {
  crop: "sys",
  slow: 0.9,
  crawls: true,
  dust: "#d9ecd0",
  newborn: { egg: "leaf", colors: ["#cfe6a8", "#7fb562", "#5d9a5e"] },
  tail: { color: A, widths: [15, 12, 5], length: 74, front: [128, 174, 4, -190], side: [40, 170, 180, 0] },
  head: [168, 106, 0.66],
  make(u, adult) {
    const dots = adult ? Y : B;
    // Một vòng thân cuộn: mặt trên sáng, bụng kem ở mép dưới.
    const coil = (key: string, y: number, w: number, h: number) => {
      const ring = `<rect x="${100 - w}" y="${y - h}" width="${w * 2}" height="${h * 2}" rx="${h}"/>`;
      return `<g fill="${A}">${ring}</g>${shade(
        `${u}${key}`,
        ring,
        `<path d="M${100 - w} ${y + h * 0.42}q${w} ${h * 0.9} ${w * 2} 0v${h}h${-w * 2}z" fill="${L}"/><path d="M${100 - w} ${y - h * 0.7}q${w} ${h * 0.7} ${w * 2} 0v${-h}h${-w * 2}z" fill="${B}" opacity=".4"/>`,
        [-0.62, -0.22, 0.22, 0.62].map((k) => `<circle cx="${100 + w * k}" cy="${y + (1 - Math.abs(k)) * h * 0.12}" r="4.6" fill="${dots}"/>`).join(""),
      )}`;
    };
    const { body, spine } = snakeShape(4, 0);
    return {
      back: adult
        ? mirror(`<path d="M68 60C40 56 26 78 32 106c4 17 24 26 46 20z" fill="${B}"/><path d="M58 70c-13 2-19 16-15 33M62 82c-8 3-11 12-8 24" stroke="${Y}" stroke-width="4.6" fill="none" stroke-linecap="round"/>`)
        : "",
      skull: `<g fill="${A}">${SKULL}</g>
${shade(`${u}a`, SKULL, `<ellipse cx="100" cy="146" rx="62" ry="30" fill="${B}" opacity=".45"/><path d="M60 76c3-13 14-20 30-23-10 6-19 12-22 23-2 6-9 5-8 0z" fill="#c4eba6"/>`)}<path d="M100 50l9 10-9 10-9-10z" fill="${adult ? "#e0566a" : B}"/>
${adult ? `<path d="M81 47l3-20 10 11 6-18 6 18 10-11 3 20q-19-6-38 0z" fill="${Y}"/><circle cx="100" cy="20" r="3.4" fill="#e0566a"/>` : ""}`,
      face: `<path d="M100 100c20 0 32 5 32 14 0 9-14 14-32 14s-32-5-32-14c0-9 12-14 32-14z" fill="${L}"/>
<path data-p="tongue" d="M100 119v11M100 130l-5 7M100 130l5 7" stroke="#e0566a" stroke-width="3" fill="none" stroke-linecap="round"/>${eyes(87, 26, "#c98a2b", adult ? 9 : 10.6)}${blush(104, 43, "#f2a08a")}${mirror(`<circle cx="95" cy="104" r="1.7" fill="${INK}"/>`)}${mouth(111)}`,
      front: `${coil("b", 169, 56, 15)}${coil("d", 150, 43, 14)}<path d="M80 150c-2-18 6-32 20-32s22 14 20 32q-20 8-40 0z" fill="${A}"/><path d="M89 152c-1-14 4-24 11-24s12 10 11 24q-11 4-22 0z" fill="${L}"/><ellipse cx="100" cy="127" rx="19" ry="8" fill="${B}" opacity=".4"/>`,
      far: "",
      side: `<path data-p="snake" d="${body}" fill="${A}"/><path data-p="snakeDots" d="${spine}" fill="none" stroke="${dots}" stroke-width="8" stroke-linecap="round" stroke-dasharray=".1 20"/>`,
      near: "",
    };
  },
};
