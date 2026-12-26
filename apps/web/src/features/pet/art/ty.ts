import { coin, collar, mirror, nose, stroke, whiskers } from "./parts";
import { quad } from "./quad";

// Chuột (Tý).
export const ty = quad({
  crop: "sql",
  dust: "#e3e6ec",
  egg: ["#9fabbc", "#6f7d90", "#f0c04f"],
  head: [154, 88, 0.8],
  c: { A: "#9fabbc", B: "#73818f", H: "#c3ccd8", L: "#f6f0ea", F: "#f0a9a6", claw: "#c97c7c" },
  parts: (adult) => ({
    back: mirror(`<circle cx="54" cy="50" r="27" fill="#8795a7"/>
<circle cx="55" cy="51" r="17" fill="#f4b6b3"/>`),
    nose: nose("#e0787a"),
    over: `<path d="M95 119h10v8q-5 3-10 0z" fill="#fff" stroke="#c9ccd4" stroke-width="1.2"/>
<path d="M100 119v9" stroke="#c9ccd4" stroke-width="1.2"/>
${whiskers("#73818f")}`,
    tailF: stroke("#eba3a0", 6, "M132 172c30 10 48-8 38-28-6-10-18-4-14 6"),
    tailS: stroke("#eba3a0", 6, "M66 142C40 150 22 138 26 116c2-12 16-12 16-2"),
    chest: adult ? collar("#b9402a", coin(100, 151, 12)) : "",
    overS: adult
      ? `<path d="M134 110q-7 28 5 50" stroke="#b9402a" stroke-width="7" fill="none" stroke-linecap="round"/>
${coin(140, 162, 9)}`
      : "",
  }),
});
