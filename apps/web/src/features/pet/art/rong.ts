import { INK, mirror } from "./parts";
import { quad } from "./quad";

// Rồng (Thìn).
const G = "#ecb540";
const M = "#1f5f73";
const M2 = "#3790a6";

const MANE = `<path d="M62 58C42 50 28 56 16 46c1 13 9 21 20 23-10 3-20 1-27-5 1 15 12 25 26 25-7 5-15 6-23 3 6 14 22 20 38 14-3 6-8 9-14 10 14 7 32 2 42-14z" fill="${M}"/>
<path d="M32 60q12 5 24 5M30 82q12 1 24-3M40 102q9-3 16-9" stroke="${M2}" stroke-width="3" fill="none" stroke-linecap="round"/>`;

export const rong = quad({
  crop: "java",
  dust: "#bfe6dd",
  fly: "cloud",
  newborn: { egg: "scale", colors: ["#3fb39c", "#23806f", "#ecb540"] },
  tail: {
    color: "#37a992",
    widths: [19, 14, 8],
    length: 100,
    front: [130, 170, 10, -122],
    side: [64, 142, 172, 158],
    end: `<path d="M-6 0c0-11 10-19 27-19-4 5-4 8-2 11 5-1 9 0 14 4-8 1-10 4-9 9-3 5-9 9-17 10 1-3 0-6-2-7-6 0-11-3-11-8z" fill="${G}"/><path d="M1 0c2-5 7-8 14-9-1 4 0 7 3 9-4 1-6 3-7 6-5 0-9-2-10-6z" fill="#fbe08a"/>`,
  },
  head: [152, 84, 0.8],
  c: { A: "#37a992", B: "#23806f", H: "#79d4bf", L: "#f8ebc0", F: "#2b8f7b", claw: "#f8ebc0", eye: "#e2a63a" },
  parts: (adult) => {
    const horn = adult
      ? `<path d="M80 52C77 34 80 18 66 2c0 10-3 13-12 11 2 6 5 9 9 11-4 1-8 0-12-3 2 9 8 12 15 13 0 7 3 13 8 20z" fill="${G}"/><path d="M76 46c-1-10 0-22-6-31" stroke="#fff" stroke-width="2.4" opacity=".5" fill="none" stroke-linecap="round"/>`
      : `<path d="M81 52c-4-10-3-20-11-29-1 7-5 9-10 8 1 5 4 8 8 9 0 7 2 12 6 16z" fill="${G}"/>`;
    const fin = `<path d="M60 70C46 62 34 66 28 77c8-1 10 2 9 8-6 0-10 4-10 11 8-3 12-1 14 5 3-1 15-8 22-12z" fill="${M}"/><path d="M54 80c-7-3-12-2-17 1M53 90c-6 0-10 2-14 5" stroke="${M2}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    return {
      back: `${mirror(`${adult ? MANE : ""}${horn}`)}<path d="M100 22c5 8 12 11 12 24H88c0-13 7-16 12-24z" fill="${M}"/>`,
      ears: [58, 82, fin],
      nose: mirror(`<ellipse cx="92" cy="105" rx="2.6" ry="2" fill="${INK}"/><path d="M67 72q9-8 19-3" stroke="#23806f" stroke-width="4.6" stroke-linecap="round" fill="none"/>`),
      over: `<g data-p="whisk">${mirror(`<path d="M72 110c-14-3-23 3-28 ${adult ? 24 : 14}" stroke="${G}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`)}</g><circle cx="100" cy="60" r="5.5" fill="${G}"/><circle cx="98.4" cy="58.4" r="1.7" fill="#fff" opacity=".85"/>`,
      bodyF: `<path d="M80 148h40M79 160h42M82 172h36" stroke="${G}" stroke-width="2.6" opacity=".55"/>`,
      chest: adult ? `<circle cx="100" cy="152" r="11.5" fill="#fff3c4"/><circle cx="100" cy="152" r="11.5" fill="none" stroke="${G}" stroke-width="2.8"/><circle cx="96" cy="148" r="3.2" fill="#fff"/>` : "",
      bodyS: `<path d="M84 162l-1 9M102 164v9M120 162l2 9M136 157l3 8" stroke="${G}" stroke-width="2.6" opacity=".6"/>`,
      underS: adult
        ? `<path d="M60 128C50 112 52 98 44 86c12 2 20 10 23 20 0-12 1-22 9-31 6 9 9 17 9 26 4-11 9-19 19-24 0 10 2 18 3 26 6-8 12-12 20-13-2 9 0 17 3 27z" fill="${M}"/><path d="M66 116c-3-8-5-14-9-19M82 110c0-10-1-14-3-21M101 108c0-8 0-12 1-18" stroke="${M2}" stroke-width="3" fill="none" stroke-linecap="round"/>`
        : `<path d="M62 122l3-15 10 9 6-14 10 11 7-13 9 13 9-10 6 15z" fill="${M}"/>`,
    };
  },
});
