import { mirror, stroke } from "./parts";
import { quad } from "./quad";

// Khỉ (Thân).
export const than = quad({
  crop: "sys",
  hop: 1.7,
  dust: "#e9d9c5",
  egg: ["#9d6d47", "#6f4729", "#f7d6b2"],
  head: [152, 86, 0.8],
  c: { A: "#9d6d47", B: "#724a2c", H: "#c08f66", L: "#f7d6b2", F: "#f7d6b2", claw: "#b98a62" },
  parts: (adult) => ({
    back:
      mirror(`<circle cx="46" cy="88" r="18" fill="#9d6d47"/>
<circle cx="46" cy="89" r="10" fill="#f3b99b"/>`) + `<path d="M100 48c-12-10-14-22-6-34 2 8 4 10 8 12 2-6 6-10 12-12-2 14-4 24-8 34z" fill="#724a2c"/>`,
    mask: `<path d="M100 72c9-12 24-13 33-5 9 9 8 24 1 34 2 20-14 30-34 30s-36-10-34-30c-7-10-8-25 1-34 9-8 24-7 33 5z" fill="#f7d6b2"/>`,
    nose: mirror(`<ellipse cx="96" cy="106" rx="2.2" ry="1.8" fill="#724a2c"/>`),
    my: 113,
    top: adult
      ? `<path d="M55 66q45-20 90 0" stroke="#f0c04f" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M93 58c0-10-8-12-10-6M107 58c0-10 8-12 10-6" stroke="#f0c04f" stroke-width="4.5" fill="none" stroke-linecap="round"/>`
      : "",
    tailF: stroke("#9d6d47", 8, "M132 170c34 6 50-20 38-44-8-14-26-6-20 8 3 6 10 4 10-1"),
    tailS: stroke("#9d6d47", 8, "M68 134C38 142 24 112 36 90c8-14 26-6 20 8-3 6-10 4-10-1"),
    chest: adult ? `<path d="M68 138q32 18 64 0l4 12q-36 18-72 0z" fill="#c33b2e"/>` : "",
  }),
});
