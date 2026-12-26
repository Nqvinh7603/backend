import { mirror, stroke } from "./parts";
import { quad } from "./quad";

// Chó (Tuất).
export const tuat = quad({
  crop: "sql",
  hop: 1.3,
  dust: "#f1e2cb",
  egg: ["#dda055", "#a5672e", "#c33b2e"],
  head: [154, 86, 0.8],
  c: { A: "#dda055", B: "#b87a35", H: "#f0bf80", L: "#fff4e2", F: "#fff4e2", claw: "#b87a35" },
  parts: (adult) => ({
    mark: `<path d="M100 40q-14 40-4 62h8q10-22-4-62z" fill="#fff4e2"/>`,
    top: mirror(
      adult
        ? `<path d="M58 66L46 22c18 2 32 14 38 28z" fill="#a5672e"/>
<path d="M61 54l-6-20c9 3 16 10 19 17z" fill="#f3b99b"/>`
        : `<path d="M72 48C50 40 36 52 34 78c0 14 8 20 16 14 10-8 18-22 22-44z" fill="#a5672e"/>`,
    ),
    tailF: stroke("#dda055", 13, "M132 168c26 6 44-12 36-32-6-12-20-6-16 6"),
    tailS: stroke("#dda055", 13, "M68 130C44 128 36 106 48 94c10-8 22 2 14 12"),
    chest: adult
      ? `<path d="M68 134q32 18 64 0l2 10q-10 6-22 8l-8 22-14-20q-14-3-24-10z" fill="#c33b2e"/>
<circle cx="101" cy="152" r="5" fill="#f0c04f"/>`
      : "",
    overS: adult ? `<path d="M132 108q-8 28 6 52" stroke="#c33b2e" stroke-width="9" fill="none" stroke-linecap="round"/>` : "",
  }),
});
