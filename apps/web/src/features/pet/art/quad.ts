import { blush, DARK, eyes, leg, mirror, mouth, nose, shade } from "./parts";
import type { PetArt } from "./types";

// Con bốn chân dùng chung khung thân; mỗi con chỉ khai màu và bộ phận riêng.
// A thân, B mảng tối, H mảng sáng, L bụng và mõm, F bàn chân.
type Colors = { A: string; B: string; H: string; L: string; F?: string; claw?: string; blush?: string };
type Parts = {
  tailF: string;
  tailS: string;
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
};

const SKULL = `<path d="M100 44c31 0 48 17 48 42 0 27-20 43-48 43S52 113 52 86c0-25 17-42 48-42z"/>`;
const BODY = `<path d="M64 178c-3-34 10-54 36-54s39 20 36 54c-1 5-6 6-12 6H76c-6 0-11-1-12-6z"/>`;
const TORSO = `<path d="M58 138c0-22 20-33 48-33s52 11 52 34c0 20-18 29-52 29s-48-10-48-30z"/>`;

export function quad({ c, parts, ...rest }: Omit<PetArt, "make"> & { c: Colors; parts: (adult: boolean) => Parts }): PetArt {
  const { A, B, H, L, F = B, claw = B } = c;
  return {
    hop: 1,
    ...rest,
    make(id, adult) {
      const p = parts(adult);
      const eyeY = p.ey ?? 90;
      const muzzle = p.mask ?? `<path d="M100 97c20 0 32 6 32 17 0 12-15 19-32 19s-32-7-32-19c0-11 12-17 32-17z" fill="${L}"/>`;
      const skullShade = `<ellipse cx="100" cy="144" rx="60" ry="30" fill="${B}" opacity=".4"/><ellipse cx="78" cy="56" rx="22" ry="9" fill="${H}" opacity=".85" transform="rotate(-20 78 56)"/>`;
      const paws = mirror(
        `<path d="M74 184c-10 0-15-4-14-10 1-7 9-9 16-7 8 2 10 9 9 17z" fill="${F}"/><path d="M66 184v-5M73 184v-5" stroke="${claw}" stroke-width="2.2" stroke-linecap="round"/>`,
      );
      return {
        back: p.back ?? "",
        skull: `<g fill="${A}">${SKULL}</g>${shade(`${id}a`, SKULL, skullShade, p.mark)}${p.top ?? ""}`,
        face: `${muzzle}${eyes(eyeY, p.ex ?? 22)}${blush(eyeY + 15, 40, c.blush ?? "#f59a8c")}${p.nose ?? nose(DARK)}${mouth(p.my ?? 115)}${p.over ?? ""}`,
        front: `<g data-p="tail" data-o="134 168">${p.tailF}</g><g fill="${A}">${BODY}</g>${shade(`${id}b`, BODY, "", p.bodyF)}
          <path d="M82 184c-3-22 4-38 18-38s21 16 18 38z" fill="${L}"/>${paws}${p.chest ?? ""}`,
        far: leg(84, 152, B, F, 1) + leg(130, 152, B, F, 3),
        side: `<g data-p="tail" data-o="66 132">${p.tailS}</g><g fill="${A}">${TORSO}</g>
          ${shade(`${id}c`, TORSO, `<path d="M66 160c22 10 66 10 92-10v26H66z" fill="${L}"/>`, p.bodyS)}
          <path d="M78 117c10-5 20-6 32-5" stroke="${H}" stroke-width="5" stroke-linecap="round" fill="none"/>${p.overS ?? ""}`,
        near: leg(74, 152, A, F, 0, claw) + leg(142, 152, A, F, 2, claw),
      };
    },
  };
}
