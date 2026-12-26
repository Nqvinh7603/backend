// Nét vẽ dùng chung của các con vật. Khung đầu và thân 200×200, trục đối xứng x = 100, mặt đất y = 184.
export const INK = "#0f172a";
export const DARK = "#2b2f3a";

const SIDES = [-1, 1];

export const mirror = (svg: string) => `${svg}<g transform="translate(200 0) scale(-1 1)">${svg}</g>`;

// Bộ phận có đôi (tai, tay, cánh): mỗi bên một nhóm riêng, xoay quanh (x, y). Góc dương luôn là đưa ra ngoài và lên trên.
export const pair = (part: string, x: number, y: number, svg: string) => {
  const one = (index: number) => `<g data-p="${part}" data-i="${index}" data-o="${x} ${y}">${svg}</g>`;
  return `${one(0)}<g transform="translate(200 0) scale(-1 1)">${one(1)}</g>`;
};

// tint: màu ánh lên ở nửa dưới con ngươi, mỗi loài một màu.
export function eyes(y: number, dx: number, tint = "#5f7fb8", r = 9.4) {
  const open = SIDES.map((side) => {
    const x = 100 + side * dx;
    return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.16}" fill="${INK}"/>
      <path d="M${x - r * 0.78} ${y + r * 0.22}a${r * 0.78} ${r * 0.86} 0 0 0 ${r * 1.56} 0q-${r * 0.78} ${r * 0.5} -${r * 1.56} 0z" fill="${tint}"/>
      <ellipse cx="${x - r * 0.26}" cy="${y - r * 0.42}" rx="${r * 0.38}" ry="${r * 0.42}" fill="#fff"/>
      <circle cx="${x + r * 0.36}" cy="${y + r * 0.34}" r="${r * 0.17}" fill="#fff" opacity=".9"/>`;
  }).join("");
  const shut = SIDES.map((side) => `<path data-p="arc" d="M${100 + side * dx - 8} ${y + 2}q8 -9 16 0"/>`).join("");
  return `<g data-p="lids"><g data-p="open">${open}</g>
    <g data-p="shut" display="none" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round">${shut}</g></g>`;
}

export const blush = (y: number, dx: number, color = "#f08a7c") => mirror(`<ellipse cx="${100 - dx}" cy="${y}" rx="7" ry="4.2" fill="${color}" opacity=".6"/>`);

// smile: miệng thường; yum: miệng há khi ăn, gầm, gáy.
export function mouth(y: number, w = 7) {
  return `<path data-p="smile" d="M${100 - w} ${y}q${w / 2} ${w * 0.62} ${w} 0q${w / 2} ${w * 0.62} ${w} 0" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    <g data-p="yum" display="none"><path d="M${100 - w - 1} ${y - 1}h${2 * w + 2}c0 8-3 12-${w + 1} 12s-${w + 1}-4-${w + 1}-12z" fill="#7a1f2b"/>
    <path d="M${100 - w + 3} ${y + 8}q${w - 3} -5 ${2 * w - 6} 0q-${w - 3} 4 -${2 * w - 6} 0z" fill="#f08a7c"/></g>`;
}

// Lọn lông xoáy (bờm, đuôi lân).
export const curl = (x: number, y: number, r: number, color: string, line: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>
  <path d="M${x + r * 0.48} ${y}a${r * 0.48} ${r * 0.48} 0 1 1 -${r * 0.48} -${r * 0.48}" fill="none" stroke="${line}" stroke-width="2.4" stroke-linecap="round" opacity=".65"/>`;

// Chân khi đi ngang: quay quanh hông (data-x, data-y), bàn chân gập ở cổ chân; index quyết chân nào bước trước.
export const leg = (x: number, hip: number, color: string, paw: string, index: number, claw?: string) =>
  `<g data-p="leg" data-i="${index}" data-x="${x}" data-y="${hip}"><path d="M${x - 10} ${hip - 8}h20l-2 ${184 - hip - 1}q0 8-8 8t-8-8z" fill="${color}"/>
  <g data-p="paw" data-i="${index}" data-o="${x} 175"><path d="M${x - 9} 176q0-7 9-7 16 0 16 10 0 5-5 5h-15q-5 0-5-5z" fill="${paw}"/>${claw ? `<path d="M${x + 4} 184v-4M${x + 9} 184v-4" stroke="${claw}" stroke-width="2" stroke-linecap="round"/>` : ""}</g></g>`;

// Mảng tối, mảng sáng cắt gọn theo hình.
export const shade = (id: string, shape: string, under: string, over = "") =>
  `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${under}${over}</g>`;

export const nose = (color: string) =>
  `<path d="M91 103c0-4 4-5.5 9-5.5s9 1.5 9 5.5-5 7-9 7-9-3-9-7z" fill="${color}"/><ellipse cx="97" cy="101" rx="2.6" ry="1.4" fill="#fff" opacity=".6"/>`;

export const whiskers = (color: string) =>
  `<g data-p="whisk">${mirror(`<path d="M70 108l-24-5M70 114l-23 4" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`)}</g>`;

export const coin = (x: number, y: number, r: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#f0c04f"/>
  <circle cx="${x}" cy="${y}" r="${r - 2.5}" fill="none" stroke="#c98f27" stroke-width="2"/>
  <path d="M${x - r * 0.28} ${y - r * 0.28}h${r * 0.56}v${r * 0.56}h-${r * 0.56}z" fill="#c98f27"/>`;

export const collar = (color: string, charm: string) =>
  `<path d="M71 135q29 16 58 0" stroke="${color}" stroke-width="7" fill="none" stroke-linecap="round"/>${charm}`;

export const BELL = `<circle cx="100" cy="148" r="8" fill="#f0c04f"/><path d="M93 148h14M100 149v5" stroke="#9a6a1c" stroke-width="2.2" stroke-linecap="round"/>`;

export const stroke = (color: string, width: number, d: string) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
