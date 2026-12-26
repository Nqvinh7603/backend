import { blush, eyes, mirror, pair, shade } from "./parts";
import type { PetArt } from "./types";

// Phượng.
const A = "#dd4a60";
const B = "#a92c4b";
const H = "#f58a92";
const O = "#f68f42";
const Y = "#fbcb55";
const W = "#fff0d6";
const T = "#2f8f9d";
const SKULL = `<path d="M100 40c30 0 46 18 46 44 0 27-19 44-46 44S54 111 54 84c0-26 16-44 46-44z"/>`;
const BODY = `<path d="M100 112c23 0 38 16 38 38 0 21-15 31-38 31s-38-10-38-31c0-22 15-38 38-38z"/>`;
const TORSO = `<path d="M64 140c8-18 26-28 48-28 26 0 42 13 42 30 0 19-16 29-42 29-22 0-40-10-48-31z"/>`;

// Một chiếc lông đuôi mọc từ (x, y), xoay rot độ, có mắt lông ở ngọn.
const plume = (rot: number, color: string, length: number, x = 100, y = 160) =>
  `<g transform="rotate(${rot} ${x} ${y}) translate(${x} ${y})"><path d="M0 0C-5 ${-length * 0.4} -13 ${-length * 0.66} -11 ${-length + 8}C-10 ${-length - 4} -4 ${-length - 9} 0 ${-length - 12}C4 ${-length - 9} 10 ${-length - 4} 11 ${-length + 8}C13 ${-length * 0.66} 5 ${-length * 0.4} 0 0z" fill="${color}"/>
<path d="M0 -8V${-length + 18}" stroke="#fff" stroke-width="1.8" opacity=".4"/><circle cy="${-length + 5}" r="6.6" fill="${Y}"/><circle cy="${-length + 5}" r="3.4" fill="${T}"/></g>`;
const fan = (list: [number, string, number][], x?: number, y?: number) => list.map(([rot, color, length]) => plume(rot, color, length, x, y)).join("");

export const phuong: PetArt = {
  crop: "sys",
  dust: "#ffe0b0",
  fly: "wing",
  newborn: { egg: "flame", colors: ["#e0586c", "#a92c4b", "#fbcb55"] },
  head: [146, 92, 0.76],
  make(u, adult) {
    const feet = (x: number) => `<path d="M${x} 176v8M${x - 7} 185l7-4 7 4M${x} 181v5" stroke="${O}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    const step = (x: number, index: number) => `<g data-p="leg" data-i="${index}" data-x="${x}" data-y="164"><path d="M${x} 160v23M${x - 6} 184h15" stroke="${O}" stroke-width="4.8" stroke-linecap="round" fill="none"/></g>`;
    return {
      back: "",
      skull: `<g data-p="tuft">${
        adult
          ? `<path d="M94 48C72 44 60 32 60 16c15 3 29 14 36 28zM106 48c22-4 34-16 34-32-15 3-29 14-36 28z" fill="${O}"/><path d="M98 46C82 36 78 22 83 8c12 6 18 20 18 36zM102 46c16-10 20-24 15-38-12 6-18 20-18 36z" fill="${Y}"/><path d="M100 48c-9-14-9-32 0-46 9 14 9 32 0 46z" fill="${O}"/><circle cx="100" cy="16" r="4.6" fill="${T}"/>`
          : `<path d="M98 46c-12-4-18-13-16-24 9 3 15 10 18 20 0-11 4-19 12-23 3 11-2 21-10 27z" fill="${O}"/>`
      }</g><g fill="${A}">${SKULL}</g>
${shade(`${u}a`, SKULL, `<ellipse cx="100" cy="144" rx="60" ry="30" fill="${B}" opacity=".42"/><path d="M64 72c3-14 14-22 28-24-9 6-17 13-20 25-2 6-9 5-8-1z" fill="${H}"/>`)}`,
      face: `<path d="M100 74c8-10 20-12 29-6 9 7 10 22 3 34-6 11-18 18-32 18s-26-7-32-18c-7-12-6-27 3-34 9-6 21-4 29 6z" fill="${W}"/>
${eyes(88, 22, "#b2528f", adult ? 9 : 10.4)}${blush(104, 34, "#f59a8c")}${adult ? mirror(`<path d="M66 76q8-6 16-4" stroke="${B}" stroke-width="3.6" stroke-linecap="round" fill="none"/>`) : ""}<path d="M89 99c3-4 7-6 11-6s8 2 11 6c-3 7-7 10-11 10s-8-3-11-10z" fill="${O}"/>
<path data-p="smile" d="M89 99q11 5 22 0" stroke="#c9602a" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<path data-p="yum" display="none" d="M90 100h20c-2 9-6 15-10 15s-8-6-10-15z" fill="#7a1f2b"/>`,
      front: `<g data-p="tail" data-o="100 164">${
        adult
          ? fan([[-88, O, 72], [88, O, 72], [-70, A, 84], [70, A, 84], [-52, Y, 88], [52, Y, 88]])
          : fan([[-62, O, 42], [62, O, 42]], 100, 168)
      }</g>${feet(87)}${feet(113)}<g fill="${A}">${BODY}</g>
${shade(`${u}b`, BODY, `<ellipse cx="100" cy="160" rx="24" ry="26" fill="${W}"/><ellipse cx="100" cy="122" rx="38" ry="14" fill="${B}" opacity=".5"/>`)}<path d="M88 150q4 5 8 0M104 150q4 5 8 0M96 162q4 5 8 0" stroke="${O}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,
      arms: pair("arm", 72, 134, `<path d="M78 130c-16 0-27 14-27 36 5 0 9-2 12-5 1 5 3 8 6 10 10-8 16-26 9-41z" fill="${B}"/><path d="M68 142c-4 5-6 9-6 15M73 148c-2 4-3 8-3 12" stroke="${O}" stroke-width="2.8" stroke-linecap="round" fill="none"/>`),
      far: `<g data-p="wingB" data-o="112 126"><path d="M96 126c-8-26-26-38-48-40 4 10 8 15 14 18-6 0-10 0-14-2 6 14 18 26 40 32z" fill="${B}"/></g>${step(120, 1)}`,
      side: `<g data-p="tail" data-o="80 146">${
        adult ? fan([[-110, Y, 74], [-94, O, 80], [-78, A, 84], [-62, Y, 78], [-46, O, 66]], 86, 148) : fan([[-84, O, 38], [-60, Y, 36]], 78, 146)
      }</g><g fill="${A}">${TORSO}</g>
${shade(`${u}c`, TORSO, `<path d="M84 168c32 2 64-8 74-32v40H84z" fill="${W}"/><ellipse cx="146" cy="118" rx="24" ry="14" fill="${B}" opacity=".4"/>`)}`,
      near: `${step(104, 0)}<g data-p="wing" data-o="124 132"><path d="M128 128c-8-10-24-13-40-8-13 4-22 13-27 25 7 1 11 0 15-2-1 5-1 8 1 12 6-1 11-4 14-7 2 4 4 6 7 8 16-3 28-13 30-28z" fill="${B}"/><path d="M112 129c-12 0-21 4-29 11M113 137c-7 1-13 4-17 9" stroke="${O}" stroke-width="2.8" stroke-linecap="round" fill="none"/></g>`,
    };
  },
};
