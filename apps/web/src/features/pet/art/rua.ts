import { blush, eyes, INK, leg, mirror, mouth, pair, shade } from "./parts";
import type { PetArt } from "./types";

// Rùa.
const S = "#aed486";
const D = "#86b45d";
const C = "#3f867d";
const C2 = "#69b3a7";
const E = "#2c625d";
const G = "#f0ca63";
const SKULL = `<path d="M100 38c30 0 48 19 48 45 0 28-20 46-48 46S52 111 52 83c0-26 18-45 48-45z"/>`;
const SHELL = `<path d="M44 158c0-34 22-56 56-56s56 22 56 56c0 12-24 18-56 18s-56-6-56-18z"/>`;
const DOME = `<path d="M46 158c0-36 24-58 58-58s56 22 56 58c0 6-6 8-14 8H60c-9 0-14-1-14-8z"/>`;
const SWORD = `<g data-p="sword"><g transform="rotate(-40 100 130)"><path d="M95 62h10v90H95z" fill="#8a4b2f"/><path d="M95 78h10v5H95z" fill="${G}"/><path d="M87 56h26v7H87z" fill="${G}"/><path d="M96 38h8v18h-8z" fill="#5b3320"/><circle cx="100" cy="35" r="5" fill="${G}"/></g></g>`;

export const rua: PetArt = {
  crop: "sql",
  dust: "#dcebc9",
  slow: 0.5,
  shell: true,
  newborn: { egg: "sand", colors: ["#d5e8b0", "#8fbf74", "#efc75e"] },
  head: [168, 104, 0.68],
  make(u, adult) {
    const plate = `fill="${E}" stroke="${adult ? G : C2}" stroke-width="3" stroke-linejoin="round"`;
    return {
      back: "",
      skull: `<g fill="${S}">${SKULL}</g>
${shade(`${u}a`, SKULL, `<ellipse cx="100" cy="146" rx="60" ry="30" fill="${D}" opacity=".5"/><path d="M62 76c3-14 13-22 27-25-9 6-16 13-19 25-2 6-9 5-8 0z" fill="#d6efb8"/><path d="M116 44h.1M130 54h.1M118 58h.1" stroke="${D}" stroke-width="9" stroke-linecap="round"/>`)}<g data-p="tuft"><path d="M100 42c-1-8 0-14 2-19" stroke="${E}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
<path d="M102 25c3-11 13-15 24-12-2 11-12 17-24 12z" fill="${C2}"/><path d="M101 29c-6-9-14-10-22-6 5 9 13 11 22 6z" fill="${C}"/>${
        adult ? `<g fill="#f3a6b4"><circle cx="102" cy="8" r="5"/><circle cx="109" cy="13" r="5"/><circle cx="106" cy="21" r="5"/><circle cx="98" cy="21" r="5"/><circle cx="95" cy="13" r="5"/></g><circle cx="102" cy="15" r="4.4" fill="${G}"/>` : ""
      }</g>`,
      face: `<path d="M100 101c18 0 30 5 30 14 0 9-14 14-30 14s-30-5-30-14c0-9 12-14 30-14z" fill="#f8f2d3"/>
${eyes(88, 24, "#5a8f4a", adult ? 9 : 10.4)}${blush(104, 41, "#f2a08a")}${mirror(`<circle cx="95.5" cy="105" r="1.7" fill="${INK}"/>`)}${mouth(112)}`,
      front: `${adult ? SWORD : ""}<path data-p="tail" data-o="138 172" d="M136 168c14 0 22 5 27 13-11 3-22 2-29-3z" fill="${D}"/>
${mirror(`<path d="M46 176c0-7 7-11 17-11s16 4 16 11c0 5-4 8-9 8H55c-6 0-9-3-9-8z" fill="${S}"/><path d="M55 184v-5M63 184v-5" stroke="${D}" stroke-width="2.4" stroke-linecap="round"/>`)}<g fill="${C}">${SHELL}</g>
${shade(`${u}b`, SHELL, `<path d="M52 146l12-15 15 6 1 20-15 7zM148 146l-12-15-15 6-1 20 15 7z" ${plate}/><path d="M86 141l14-8 14 8v18l-14 8-14-8z" ${plate}/><path d="M52 136c4-10 10-17 19-22" stroke="${C2}" stroke-width="5" stroke-linecap="round" fill="none"/><ellipse cx="100" cy="112" rx="42" ry="14" fill="${INK}" opacity=".16"/>`)}
<path d="M43 157c14 9 35 12 57 12s43-3 57-12c3 10-2 15-10 18-12 4-29 6-47 6s-35-2-47-6c-8-3-13-8-10-18z" fill="${G}"/><path d="M62 172q38 8 76 0" stroke="#fff3bf" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/>`,
      arms: pair("arm", 58, 152, `<path d="M64 146c-14 2-24 12-26 27 0 6 6 8 11 5 10-5 18-13 23-22z" fill="${S}"/><path d="M42 177l3-5M49 175l2-5" stroke="${D}" stroke-width="2.4" stroke-linecap="round"/>`),
      far: leg(84, 160, D, D, 1) + leg(132, 160, D, D, 3),
      side: `<path data-p="tail" data-o="58 160" d="M60 154c-14 0-24 5-29 14 11 4 22 4 31 0z" fill="${D}"/>${adult ? SWORD : ""}<path data-p="throat" d="M126 162c14 2 28-6 34-18l12-20-18-10-26 22z" fill="${S}"/><g fill="${C}">${DOME}</g>
${shade(`${u}c`, DOME, `<path d="M90 123l14-8 14 8v18l-14 8-14-8zM60 136l15-9 10 7v17l-14 7-13-7zM124 134l11-7 13 9 3 14-14 8-13-7z" ${plate}/><path d="M60 128c7-12 16-19 28-22" stroke="${C2}" stroke-width="5" stroke-linecap="round" fill="none"/>`)}
<path d="M42 156q62 13 122-2c4 10 0 15-9 16-34 5-68 5-101 0-9-1-14-6-12-14z" fill="${G}"/><path d="M58 167q48 6 92 0" stroke="#fff3bf" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/>`,
      near: leg(72, 162, S, S, 0, D) + leg(144, 162, S, S, 2, D),
    };
  },
};
