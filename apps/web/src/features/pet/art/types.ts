import type { Crop } from "../garden";
import type { Tail } from "./tail";

// Một dáng của con vật, chia thành bộ phận rời (chuỗi SVG tĩnh của mình) để máy chạy cử động từng phần qua data-p.
// arms: tay, vẽ đè lên đầu để đưa lên mặt được.
export type Look = { back: string; skull: string; face: string; front: string; arms?: string; far: string; side: string; near: string };

// Lúc mới sinh. Con đẻ trứng: trứng nằm trong ổ của loài đó. Con đẻ con: ngủ trong giỏ có chăn, hoặc trong ổ rơm.
export type EggKind = "scale" | "leaf" | "hen" | "sand" | "flame";
export type Newborn = { egg: EggKind; colors: [string, string, string] } | { bed: "basket" | "hay"; cloth: [string, string]; paw: string };

export type PetArt = {
  // Quả con này ăn.
  crop: Crop;
  // Màu bụi dưới chân khi chạy, nhảy.
  dust: string;
  newborn: Newborn;
  // Đuôi mềm nhiều đốt; con không có thì đuôi nằm trong hình (data-p="tail").
  tail?: Tail;
  // Vị trí và cỡ đầu khi đi ngang: x, y, tỉ lệ.
  head: [number, number, number];
  // Sức bật, độ chậm và độ nhanh khi đi (1 = thường); bay bằng mây hay cánh; rụt được vào mai.
  hop?: number;
  slow?: number;
  quick?: number;
  fly?: "cloud" | "wing";
  shell?: true;
  // Trườn: khi đi ngang cả thân là một đường sóng, không có đuôi riêng.
  crawls?: true;
  // prefix: tiền tố cho id trong SVG (clipPath), mỗi lần vẽ một tiền tố khác nhau.
  make: (prefix: string, adult: boolean) => Look;
};
