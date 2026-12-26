import type { Crop } from "../garden";

// Một dáng của con vật, chia thành bộ phận rời (chuỗi SVG tĩnh của mình) để máy chạy cử động từng phần qua data-p.
export type Look = { back: string; skull: string; face: string; front: string; far: string; side: string; near: string };

export type PetArt = {
  // Quả con này ăn.
  crop: Crop;
  // Màu bụi dưới chân khi chạy, nhảy.
  dust: string;
  // Màu vỏ trứng: nền, đốm, hoa văn.
  egg: [string, string, string];
  // Vị trí và cỡ đầu khi đi ngang: x, y, tỉ lệ.
  head: [number, number, number];
  // Sức bật, độ chậm và độ nhanh khi đi (1 = thường); bay bằng mây hay cánh; rụt được vào mai.
  hop?: number;
  slow?: number;
  quick?: number;
  fly?: "cloud" | "wing";
  shell?: true;
  // prefix: tiền tố cho id trong SVG (clipPath), mỗi lần vẽ một tiền tố khác nhau.
  make: (prefix: string, adult: boolean) => Look;
};
