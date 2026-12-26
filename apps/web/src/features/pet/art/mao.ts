import { BELL, collar, mirror, nose, stroke, whiskers } from "./parts";
import { quad } from "./quad";

// Mèo (Mão).
export const mao = quad({
  crop: "spring",
  hop: 1.5,
  dust: "#f1e8da",
  bed: "basket",
  cloth: ["#7fb0d8", "#ffffff"],
  skull: "cheeks",
  tail: { color: "#4a4550", widths: [13, 12, 11], length: 92, front: [132, 173, 6, -165], side: [60, 136, 192, 100], marks: [[0.86, 1, "#f8ecd9"]] },
  head: [154, 88, 0.8],
  c: { A: "#f8ecd9", B: "#dcc8ab", H: "#fffaf0", L: "#fffdf8", F: "#fffdf8", claw: "#c9b495", eye: "#6fa35a" },
  parts: (adult) => ({
    back: `<g data-p="ear" data-i="0" data-o="70 62"><path d="M54 76c-4-18-5-36-2-52q21 8 36 26z" fill="#e79a4b"/>
<path d="M61 60c-2-9-2-17-1-24q11 5 19 15z" fill="#f6b8ae"/></g>
<g transform="translate(200 0) scale(-1 1)"><g data-p="ear" data-i="1" data-o="70 62"><path d="M54 76c-4-18-5-36-2-52q21 8 36 26z" fill="#4a4550"/>
<path d="M61 60c-2-9-2-17-1-24q11 5 19 15z" fill="#f6b8ae"/></g></g>
${adult ? mirror(`<path d="M50 94c-12 2-18 8-26 8 4 6 10 7 14 7-3 5-7 7-11 8 9 6 20 3 28-3z" fill="#fffdf8"/>`) : ""}`,
    mark: `<path d="M44 40h44q2 24-14 34T44 78z" fill="#e79a4b"/>
<path d="M160 36h-34q-2 24 10 32t24 6z" fill="#4a4550"/>`,
    nose: nose("#e88b8b"),
    over: whiskers("#b9a88f"),
    bodyS: `<path d="M96 100h30q4 24-14 28t-22-8z" fill="#e79a4b"/>
<path d="M54 120q18-4 22 12t-14 20H50z" fill="#4a4550"/>`,
    chest: adult ? collar("#c33b2e", BELL) : "",
    overS: adult ? `<path d="M134 110q-7 28 5 50" stroke="#c33b2e" stroke-width="6" fill="none" stroke-linecap="round"/>` : "",
  }),
});
