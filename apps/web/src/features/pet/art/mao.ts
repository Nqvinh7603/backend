import { BELL, collar, mirror, nose, stroke, whiskers } from "./parts";
import { quad } from "./quad";

// Mèo (Mão).
export const mao = quad({
  crop: "spring",
  hop: 1.5,
  dust: "#f1e8da",
  egg: ["#f7ead6", "#e79a4b", "#4a4550"],
  head: [154, 88, 0.8],
  c: { A: "#f8ecd9", B: "#dcc8ab", H: "#fffaf0", L: "#fffdf8", F: "#fffdf8", claw: "#c9b495" },
  parts: (adult) => ({
    back: `<path d="M56 74L52 26q22 6 34 24z" fill="#e79a4b"/>
<path d="M61 58l-2-20q10 4 16 12z" fill="#f6b8ae"/>
<path d="M144 74l4-48q-22 6-34 24z" fill="#4a4550"/>
<path d="M139 58l2-20q-10 4-16 12z" fill="#f6b8ae"/>
${adult ? mirror(`<path d="M54 92c-12 2-18 8-26 8 4 6 10 7 14 7-3 5-7 7-11 8 9 6 20 3 28-3z" fill="#fffdf8"/>`) : ""}`,
    mark: `<path d="M44 40h44q2 24-14 34T44 78z" fill="#e79a4b"/>
<path d="M160 36h-34q-2 24 10 32t24 6z" fill="#4a4550"/>`,
    nose: nose("#e88b8b"),
    over: whiskers("#b9a88f"),
    tailF: stroke("#4a4550", 12, "M132 168c28 8 44-14 34-40-4-10 4-16 10-10"),
    tailS: stroke("#4a4550", 12, "M68 134C44 140 40 116 50 96c4-10-4-18-12-12"),
    bodyS: `<path d="M96 100h30q4 24-14 28t-22-8z" fill="#e79a4b"/>
<path d="M54 120q18-4 22 12t-14 20H50z" fill="#4a4550"/>`,
    chest: adult ? collar("#c33b2e", BELL) : "",
    overS: adult ? `<path d="M134 110q-7 28 5 50" stroke="#c33b2e" stroke-width="6" fill="none" stroke-linecap="round"/>` : "",
  }),
});
