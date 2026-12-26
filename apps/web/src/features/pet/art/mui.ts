import { mirror, nose } from "./parts";
import { quad } from "./quad";

// Dê (Mùi).
export const mui = quad({
  crop: "spring",
  hop: 1.8,
  dust: "#e9efe0",
  egg: ["#f1ebe0", "#b9935f", "#8fbd7e"],
  head: [156, 84, 0.79],
  c: { A: "#eadfcd", B: "#c4b498", H: "#ffffff", L: "#fffdf9", F: "#5b4a3d", claw: "#a48f78" },
  parts: (adult) => ({
    back: mirror(
      (adult
        ? `<path d="M80 50C66 18 30 14 20 40c-6 18 10 32 24 24 9-6 6-19-3-18" fill="none" stroke="#b9935f" stroke-width="12" stroke-linecap="round"/>
<path d="M62 30l-5 9M46 24l-1 10M31 31l7 7M25 46l9-1" stroke="#8f6c3f" stroke-width="2.6" stroke-linecap="round"/>`
        : `<path d="M80 50C76 34 66 26 54 26" fill="none" stroke="#b9935f" stroke-width="10" stroke-linecap="round"/>`) +
        `<path d="M56 74C40 70 28 78 22 92c14 6 28 2 38-6z" fill="#d2c5b0"/>
<path d="M52 79c-9-1-16 3-20 9 8 2 16 0 22-4z" fill="#f6c3b6"/>`,
    ),
    top: `<path d="M80 52c2-12 10-18 20-18s18 6 20 18c-6-4-10-3-13 1-4-5-10-5-14 0-3-4-7-5-13-1z" fill="#fff"/>`,
    nose: nose("#c98a7c"),
    over: `<path d="M90 130c0 ${adult ? "16 4 24 12 32 4-8 8-16 8-32" : "8 4 13 10 17 5-4 10-9 10-17"}z" fill="#fff" stroke="#d2c5b0" stroke-width="1.6"/>`,
    tailF: `<path d="M134 166c12-8 26-8 32-22 6 16 0 32-28 34z" fill="#f4eee3" stroke="#d2c5b0" stroke-width="2"/>`,
    tailS: `<path d="M66 126c-10-4-16-14-14-26 12 2 22 10 24 20z" fill="#f4eee3" stroke="#d2c5b0" stroke-width="2"/>`,
    chest: adult ? `<path d="M71 135q29 14 58 0" stroke="#5d9a5e" stroke-width="7" fill="none" stroke-linecap="round"/>` : "",
  }),
});
