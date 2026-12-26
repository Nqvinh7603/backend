import { blush, DARK, eyes, leg, mirror, mouth, nose, pair, shade } from "./parts";
import type { Tail } from "./tail";
import type { Newborn, PetArt } from "./types";

// Con bốn chân dùng chung khung thân; mỗi con chỉ khai màu và bộ phận riêng.
// A thân, B mảng tối, H mảng sáng, L bụng và mõm, F bàn chân, eye ánh mắt.
type Colors = { A: string; B: string; H: string; L: string; F?: string; claw?: string; blush?: string; eye?: string };
type Parts = {
  // Tai xoay được, quay quanh (x, y) của tai trái.
  ears?: [number, number, string];
  // Tai cụp nằm trước đầu.
  earsFront?: boolean;
  back?: string;
  mark?: string;
  top?: string;
  mask?: string;
  nose?: string;
  over?: string;
  // Vị trí mắt (ex cách trục, ey cao) và miệng.
  ex?: number;
  ey?: number;
  my?: number;
  bodyF?: string;
  bodyS?: string;
  chest?: string;
  overS?: string;
  // Nằm sau thân khi ngồi và khi đi ngang (đuôi xoáy của lân, vây lưng của rồng).
  underF?: string;
  underS?: string;
};

// Khuôn đầu: tròn, má bầu (mèo, hổ), dài (ngựa, dê).
const SKULLS = {
  round: `<path d="M100 44c31 0 49 17 49 43 0 27-20 43-49 43S51 114 51 87c0-26 18-43 49-43z"/>`,
  cheeks: `<path d="M100 45c27 0 43 12 47 33 1 7 7 12 6 20-3 22-25 32-53 32s-50-10-53-32c-1-8 5-13 6-20 4-21 20-33 47-33z"/>`,
  long: `<path d="M100 40c26 0 41 15 42 38 1 14-4 24-6 34-3 16-16 25-36 25s-33-9-36-25c-2-10-7-20-6-34 1-23 16-38 42-38z"/>`,
};
const BLUSH_X = { round: 39, cheeks: 42, long: 32 };
const BODY = `<path d="M100 114c21 0 31 15 35 36 3 18 0 34-35 34s-38-16-35-34c4-21 14-36 35-36z"/>`;
const TORSO = `<path d="M54 140c-1-21 14-34 37-35 13 0 22 4 34 2 20-3 35 10 35 31 0 21-16 30-35 30-10 0-15-3-23-3s-14 3-23 3c-15 0-24-10-25-28z"/>`;
const HAUNCH = `<path d="M80 143c-18 0-30 12-31 28 0 9 6 13 15 13h22z"/>`;

type Quad = Omit<PetArt, "make" | "newborn"> & {
  c: Colors;
  tail?: Tail;
  skull?: keyof typeof SKULLS;
  parts: (adult: boolean) => Parts;
} & ({ newborn: Newborn } | { bed: "basket" | "hay"; cloth: [string, string] });

export function quad({ c, parts, skull = "round", ...rest }: Quad): PetArt {
  const { A, B, H, L, F = B, claw = B } = c;
  const SKULL = SKULLS[skull];
  const newborn: Newborn = "newborn" in rest ? rest.newborn : { bed: rest.bed, cloth: rest.cloth, paw: F };
  return {
    hop: 1,
    ...rest,
    newborn,
    make(id, adult) {
      const p = parts(adult);
      const eyeY = p.ey ?? 90;
      const muzzle = p.mask ?? `<path d="M100 98c21 0 33 6 33 17 0 12-15 18-33 18s-33-6-33-18c0-11 12-17 33-17z" fill="${L}"/>`;
      const skullShade = `<ellipse cx="100" cy="146" rx="62" ry="30" fill="${B}" opacity=".34"/><path d="M62 74c3-14 14-22 30-24-10 6-19 13-22 25-2 6-9 5-8-1z" fill="${H}" opacity=".9"/>`;
      const ears = p.ears ? pair("ear", ...p.ears) : "";
      // Bóng của đầu đổ xuống ngực, để đầu không dính bẹt vào thân.
      const chin = `<ellipse cx="100" cy="126" rx="40" ry="13" fill="${B}" opacity=".5"/>`;
      const hind = mirror(`<g fill="${A}">${HAUNCH}</g><path d="M82 150c-11 3-17 11-17 22" stroke="${B}" stroke-width="3" stroke-linecap="round" fill="none" opacity=".55"/>
        <path d="M44 178c0-7 7-10 16-10s15 4 15 10c0 4-3 6-7 6H51c-4 0-7-2-7-6z" fill="${F}"/><path d="M53 184v-5M60 184v-5" stroke="${claw}" stroke-width="2.2" stroke-linecap="round"/>`);
      const arms = pair(
        "arm",
        80,
        148,
        `<path d="M72 146q8-8 16 0l1 29q0 9-9 9t-10-9z" fill="${A}"/><path d="M89 152v20M70 158l-1 12" stroke="${B}" stroke-width="2.4" stroke-linecap="round" opacity=".5"/>
        <path d="M68 176c0-7 5-10 12-10s11 3 11 10c0 6-4 8-11 8s-12-2-12-8z" fill="${F}"/><path d="M76 184v-5M83 184v-5" stroke="${claw}" stroke-width="2.2" stroke-linecap="round"/>`,
      );
      return {
        back: `${p.earsFront ? "" : ears}${p.back ?? ""}`,
        skull: `<g fill="${A}">${SKULL}</g>${shade(`${id}a`, SKULL, skullShade, p.mark)}${p.top ?? ""}${p.earsFront ? ears : ""}`,
        face: `${muzzle}${eyes(eyeY, p.ex ?? 23, c.eye, adult ? 9 : 10.4)}${blush(eyeY + 16, BLUSH_X[skull], c.blush ?? "#f59a8c")}${p.nose ?? nose(DARK)}${mouth(p.my ?? 115)}${p.over ?? ""}`,
        front: `${p.underF ?? ""}${hind}<g fill="${A}">${BODY}</g>${shade(`${id}b`, BODY, `<path d="M100 118c17 0 24 14 23 32-1 16-9 26-23 26s-22-10-23-26c-1-18 6-32 23-32z" fill="${L}"/>`, `${p.bodyF ?? ""}${chin}`)}${p.chest ?? ""}`,
        arms,
        far: leg(82, 152, B, F, 1) + leg(130, 152, B, F, 3),
        side: `${p.underS ?? ""}<g fill="${A}">${TORSO}</g>
          ${shade(`${id}c`, TORSO, `<path d="M58 162c22 9 70 8 100-12v26H58z" fill="${L}"/><ellipse cx="146" cy="116" rx="24" ry="16" fill="${B}" opacity=".32"/>`, p.bodyS)}
          <path d="M72 120c6-6 14-9 24-9" stroke="${H}" stroke-width="5" stroke-linecap="round" fill="none"/>${p.overS ?? ""}`,
        near: leg(72, 152, A, F, 0, claw) + leg(142, 152, A, F, 2, claw),
      };
    },
  };
}
