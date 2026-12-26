import { eyes, blush, INK, leg, mirror, mouth, shade } from "./parts";
import type { PetArt } from "./types";

// Rùa.
export const rua: PetArt = {
  crop: "sql",
  dust: "#dcebc9",
  slow: 0.5,
  shell: true,
  egg: ["#a9cf7f", "#3d7f77", "#efc75e"],
  head: [166, 104, 0.68],
  make(u, adult) {
    const S = "#aed486",
      D = "#86b45d",
      H = "#c9e7a8",
      C = "#3f867d",
      C2 = "#5aa399",
      E = "#2c625d",
      G = "#f0ca63",
      L = "#f8f2d3";
    const skull = `<path d="M100 34c30 0 47 19 47 45 0 28-20 46-47 46S53 107 53 79c0-26 17-45 47-45z"/>`;
    const ps = adult ? `stroke="${G}" stroke-width="3" stroke-linejoin="round"` : "";
    const sword = `<g data-p="sword"><g transform="rotate(-40 100 130)"><path d="M95 62h10v90H95z" fill="#8a4b2f"/>
<path d="M95 78h10v5H95z" fill="${G}"/>
<path d="M87 56h26v7H87z" fill="${G}"/>
<path d="M96 38h8v18h-8z" fill="#5b3320"/>
<circle cx="100" cy="35" r="5" fill="${G}"/></g></g>`;
    return {
      back: "",
      skull: `<g fill="${S}">${skull}</g>
${shade(
  u + "a",
  skull,
  `<ellipse cx="100" cy="140" rx="60" ry="30" fill="${D}" opacity=".55"/>
<path d="M70 30h60l-6 24-7-2-17 9-17-9-7 2z" fill="${D}"/>
<ellipse cx="68" cy="62" rx="8" ry="13" fill="${H}" opacity=".9" transform="rotate(28 68 62)"/>`,
)}<g data-p="tuft"><path d="M100 36c-1-7 0-12 2-16" stroke="${E}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
<path d="M102 22c3-10 12-14 22-11-2 10-11 15-22 11z" fill="${C2}"/>
<path d="M101 25c-6-8-13-9-20-5 4 8 12 10 20 5z" fill="${C}"/>
${
  adult
    ? `<circle cx="102" cy="13" r="6" fill="#f3a6b4"/>
<circle cx="102" cy="13" r="2.4" fill="${G}"/>`
    : ""
}</g>`,
      face: `<path d="M100 98c17 0 28 5 28 13 0 9-13 14-28 14s-28-5-28-14c0-8 11-13 28-13z" fill="${L}"/>
${eyes(86, 23)}${blush(101, 39)}${mirror(`<circle cx="95.5" cy="101" r="1.6" fill="${INK}"/>`)}${mouth(108)}`,
      front: `${adult ? sword : ""}<path data-p="tail" data-o="138 172" d="M136 170c13 1 20 5 25 12-10 2-20 1-27-3z" fill="${D}"/>
${mirror(`<ellipse cx="63" cy="173" rx="16" ry="11" fill="${S}"/>
<path d="M53 178v4M60 180v4M67 180v4" stroke="${D}" stroke-width="2.2" stroke-linecap="round"/>`)}<path d="M44 160c0-34 23-58 56-58s56 24 56 58c0 12-24 18-56 18s-56-6-56-18z" fill="${C}"/>
<path d="M44 158c14 9 34 12 56 12s42-3 56-12c3 10-2 14-10 17-12 4-28 6-46 6s-34-2-46-6c-8-3-13-7-10-17z" fill="${G}"/>
${mirror(`<path d="M52 146l12-14 14 6 1 19-15 5z" fill="${E}" ${ps}/>
<path d="M53 138c4-9 9-16 17-21" stroke="${C2}" stroke-width="4.5" stroke-linecap="round" fill="none"/>`)}<path d="M88 140l12-7 12 7v17l-12 7-12-7z" fill="${E}" ${ps}/>`,
      far: leg(84, 162, D, D, 1) + leg(132, 162, D, D, 3),
      side: `<path data-p="tail" data-o="60 160" d="M60 156c-12 0-20 4-25 11 10 4 20 4 28 1z" fill="${D}"/>
${adult ? sword : ""}<path d="M130 158c10 2 22-4 26-16l10-16-18-8-20 18z" fill="${S}"/>
<path d="M48 158c0-36 24-60 58-60s54 24 54 58c0 6-6 8-14 8H62c-9 0-14-1-14-6z" fill="${C}"/>
<path d="M60 128c6-12 15-20 28-23" stroke="${C2}" stroke-width="5" stroke-linecap="round" fill="none"/>
<path d="M92 122l14-8 14 8v17l-14 8-14-8zM64 134l14-9 9 7v15l-13 6-12-6zM125 132l10-7 12 9 2 12-12 7-12-6z" fill="${E}" ${ps}/>
<path d="M44 158q60 12 118-2c4 9 0 14-9 15-34 5-66 5-98 0-9-1-13-6-11-13z" fill="${G}"/>`,
      near: leg(72, 164, S, S, 0, D) + leg(144, 164, S, S, 2, D),
    };
  },
};
