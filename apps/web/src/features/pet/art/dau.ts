import { blush, eyes, mirror, pair, shade } from "./parts";
import type { PetArt } from "./types";

// Gà (Dậu): gà con là cục lông vàng, lớn lên mới có mào to và đuôi dài.
const R = "#d6402f";
const Y = "#f6b93b";
const SKULL = `<path d="M100 42c30 0 46 18 46 43 0 26-19 43-46 43S54 111 54 85c0-25 16-43 46-43z"/>`;
const BODY = `<path d="M100 112c24 0 40 16 40 38 0 21-16 31-40 31s-40-10-40-31c0-22 16-38 40-38z"/>`;
const TORSO = `<path d="M64 134c8-14 26-24 50-24 26 0 42 14 42 32 0 19-16 29-42 29-24 0-42-12-50-37z"/>`;
// Lông đuôi: phiến cong, nhọn ở ngọn.
const plume = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`;
const TAIL_FRONT = `${plume("M124 172C152 170 172 150 170 112c14 34-2 66-44 70z", "#1d4f5f")}${plume("M122 166c26-6 42-28 34-64 18 32 6 66-30 76z", "#24705f")}${plume("M118 160c20-10 30-32 20-60 18 24 16 54-12 72z", R)}`;
const TAIL_SIDE = `${plume("M84 160C48 166 18 148 12 112c14 24 38 32 70 26z", "#24705f")}${plume("M84 154C46 152 22 126 26 88c10 30 30 42 60 44z", "#1d4f5f")}${plume("M84 148C52 138 36 108 46 72c4 32 20 48 46 56z", "#2f8a74")}${plume("M88 142C64 126 56 98 70 66c0 30 10 46 30 56z", R)}`;

export const dau: PetArt = {
  crop: "spring",
  hop: 1.2,
  dust: "#f7e3bd",
  newborn: { egg: "hen", colors: ["#fbe9cf", "#d9a878", "#ffffff"] },
  head: [148, 88, 0.74],
  make(u, adult) {
    const A = adult ? "#f0a040" : "#fbd45c";
    const B = adult ? "#c9702a" : "#e6ab2f";
    const H = adult ? "#ffcd85" : "#fff0a8";
    const W = adult ? "#fff1d8" : "#fff3b8";
    const wing = adult ? R : "#f3bf3f";
    const feet = (x: number) => `<path d="M${x} 176v8M${x - 7} 185l7-4 7 4M${x} 181v5" stroke="${Y}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    const step = (x: number, index: number) => `<g data-p="leg" data-i="${index}" data-x="${x}" data-y="164"><path d="M${x} 160v23M${x - 6} 184h16" stroke="${Y}" stroke-width="5" stroke-linecap="round" fill="none"/></g>`;
    return {
      back: "",
      skull: `<g data-p="tuft">${
        adult
          ? `<path d="M72 54C62 36 70 22 81 26c-1-15 14-19 19-7 5-12 20-8 19 7 11-4 19 10 9 28z" fill="${R}"/><path d="M80 44c-3-6-1-11 3-10M99 40c-2-8 0-12 3-13" stroke="#ef7a63" stroke-width="3.4" stroke-linecap="round" fill="none"/>`
          : `<path d="M92 46c-8-6-10-14-6-20 6 3 9 7 11 13 0-9 3-16 9-19 3 8 2 17-3 26z" fill="#f3bf3f"/>`
      }</g><g fill="${A}">${SKULL}</g>
${shade(`${u}a`, SKULL, `<ellipse cx="100" cy="144" rx="60" ry="30" fill="${B}" opacity=".4"/><path d="M64 74c3-14 14-22 28-24-9 6-17 13-20 25-2 6-9 5-8-1z" fill="${H}" opacity=".9"/>`)}`,
      face: `${eyes(86, 25, "#8a5a2b", adult ? 9 : 10.6)}${blush(102, 37, "#f59a7c")}${adult ? mirror(`<path d="M94 112c-10 2-13 20-4 23 7-1 9-11 7-19z" fill="${R}"/>`) : ""}<path d="M${adult ? "85 98c4-6 9-8 15-8s11 2 15 8c-4 8-9 12-15 12s-11-4-15-12" : "89 98c3-4 6-6 11-6s8 2 11 6c-3 6-7 9-11 9s-8-3-11-9"}z" fill="${Y}"/>
<path data-p="smile" d="${adult ? "M85 98q15 6 30 0" : "M89 98q11 5 22 0"}" stroke="#d98a1e" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<path data-p="yum" display="none" d="M88 99h24c-2 11-6 17-12 17s-10-6-12-17z" fill="#7a1f2b"/>`,
      front: `<g data-p="tail" data-o="124 168">${adult ? TAIL_FRONT : `<path d="M130 172c12 0 20-6 22-16-6 0-9 1-12 3 1-5 0-8-2-11-8 4-12 12-12 20z" fill="${B}"/>`}</g>${feet(86)}${feet(114)}<g fill="${A}">${BODY}</g>
${shade(`${u}b`, BODY, `<ellipse cx="100" cy="162" rx="25" ry="27" fill="${W}"/><ellipse cx="100" cy="122" rx="40" ry="14" fill="${B}" opacity=".45"/>`)}${adult ? `<path d="M66 128q8 12 14 2 6 12 13 3 7 11 14 0 7 9 13-3 6 10 14-2-6-16-34-16t-34 16z" fill="${B}"/>` : ""}`,
      arms: pair("arm", 70, 134, `<path d="M76 130c-14 0-24 14-23 36 5 0 8-2 11-5 1 4 3 6 6 7 9-8 14-24 6-38z" fill="${wing}"/><path d="M66 142c-3 5-4 9-4 14" stroke="${adult ? "#f0a040" : B}" stroke-width="3" stroke-linecap="round" fill="none"/>`),
      far: `<g data-p="wingB" data-o="112 126"><path d="M96 126c-8-22-24-32-44-32 6 18 20 32 42 36z" fill="${B}"/></g>${step(120, 1)}`,
      side: `<g data-p="tail" data-o="80 146">${adult ? TAIL_SIDE : `<path d="M72 138c-14 0-22-8-24-18 7-1 11 1 14 4 0-6 2-10 5-13 9 5 13 14 13 24z" fill="${B}"/>`}</g><g fill="${A}">${TORSO}</g>
${shade(`${u}c`, TORSO, `<path d="M86 166c30 2 62-8 72-32v40H86z" fill="${W}"/><ellipse cx="146" cy="116" rx="24" ry="14" fill="${B}" opacity=".35"/>`)}`,
      near: `${step(104, 0)}<g data-p="wing" data-o="124 132"><path d="M128 128c-10-10-28-10-44-2-8 5-13 13-14 22 8 1 12 0 16-3-1 5-1 8 1 10 20 1 38-9 41-27z" fill="${wing}"/><path d="M112 130c-10 0-18 4-25 10M112 139c-7 1-12 3-16 7" stroke="${adult ? Y : B}" stroke-width="3" fill="none" stroke-linecap="round"/></g>`,
    };
  },
};
