// Dịp lễ có hiệu ứng rơi lúc vào trang (chủ dự án 24/12/2026: "bùa thêm hiệu ứng Noel, các dịp lễ tại Việt Nam khi vào web").
// Ngày tính theo giờ Việt Nam. Lễ âm lịch ghi sẵn ngày dương cho từng năm; hết bảng thì dịp đó không hiện cho tới khi thêm năm mới.
// Tết 2030 lịch Việt Nam lệch lịch Trung Quốc một ngày, nên bảng dừng ở 2029; thêm năm thì tra lịch Việt Nam.
// Nằm ở lib vì ba nơi cùng dùng: lượt rơi và lời chào (features/season), trang phục của Otto (features/companion).

export type Shape = "snow" | "petal" | "confetti" | "star";
// outfit: món đồ Otto mang trong dịp đó (features/companion/mascot.tsx).
export type Outfit = "santa" | "blossom" | "party" | "flag" | "star";
// flyby: hình bay ngang màn hình một lượt cùng lúc với lượt rơi (Noel: ông già Noel và xe tuần lộc).
export type Occasion = { code: string; shape: Shape; colors: readonly string[]; outfit: Outfit; greeting: { vi: string; en: string }; flyby?: "santa" };

const SNOW = ["#8fb0e3", "#b7cbeb"] as const; // nền trắng: tuyết phải ngả xanh xám mới thấy; nền tối đổi sang trắng trong season.css
const BLOSSOM = ["#f2c230", "#f4a7bd"] as const; // mai vàng, đào hồng
const PINK = ["#f4a7bd", "#f7c4d2"] as const;
const FLAG = ["#d9342b", "#f2b705"] as const;
const GOLD = ["#f2b705", "#f6cf58"] as const;

// Dương lịch, lặp mỗi năm: [từ, tới] dạng MM-DD, tính cả hai đầu.
const SOLAR: readonly { from: string; to: string; occasion: Occasion }[] = [
  { from: "01-01", to: "01-01", occasion: { code: "new-year", shape: "confetti", colors: FLAG, outfit: "party", greeting: { vi: "Chúc mừng năm mới", en: "Happy New Year" } } },
  { from: "03-08", to: "03-08", occasion: { code: "women-day", shape: "petal", colors: PINK, outfit: "blossom", greeting: { vi: "Chúc mừng 8/3", en: "Happy Women's Day" } } },
  { from: "04-30", to: "05-01", occasion: { code: "reunification", shape: "confetti", colors: FLAG, outfit: "flag", greeting: { vi: "Mừng 30/4 và 1/5", en: "Happy Reunification Day" } } },
  { from: "09-02", to: "09-02", occasion: { code: "national-day", shape: "confetti", colors: FLAG, outfit: "flag", greeting: { vi: "Mừng Quốc khánh 2/9", en: "Happy National Day" } } },
  { from: "10-20", to: "10-20", occasion: { code: "vn-women-day", shape: "petal", colors: PINK, outfit: "blossom", greeting: { vi: "Chúc mừng 20/10", en: "Happy Vietnamese Women's Day" } } },
  { from: "11-20", to: "11-20", occasion: { code: "teachers-day", shape: "petal", colors: BLOSSOM, outfit: "blossom", greeting: { vi: "Tri ân thầy cô 20/11", en: "Happy Teachers' Day" } } },
  { from: "12-20", to: "12-25", occasion: { code: "noel", shape: "snow", colors: SNOW, outfit: "santa", greeting: { vi: "Giáng sinh an lành", en: "Merry Christmas" }, flyby: "santa" } },
  { from: "12-31", to: "12-31", occasion: { code: "new-year", shape: "confetti", colors: FLAG, outfit: "party", greeting: { vi: "Chúc mừng năm mới", en: "Happy New Year" } } },
];

// Âm lịch: [từ, tới] dạng YYYY-MM-DD. Tết: từ 27 tháng Chạp tới mùng 5. Trung thu: 14 và 15 tháng Tám.
const TET: Occasion = { code: "tet", shape: "petal", colors: BLOSSOM, outfit: "blossom", greeting: { vi: "Năm mới an khang", en: "Happy Lunar New Year" } };
const MID_AUTUMN: Occasion = { code: "mid-autumn", shape: "star", colors: GOLD, outfit: "star", greeting: { vi: "Trung thu vui vẻ", en: "Happy Mid-Autumn" } };
const LUNAR: readonly { from: string; to: string; occasion: Occasion }[] = [
  { from: "2027-02-03", to: "2027-02-10", occasion: TET }, // mùng 1: 06/02/2027
  { from: "2027-09-14", to: "2027-09-15", occasion: MID_AUTUMN },
  { from: "2028-01-23", to: "2028-01-30", occasion: TET }, // mùng 1: 26/01/2028
  { from: "2028-10-02", to: "2028-10-03", occasion: MID_AUTUMN },
  { from: "2029-02-10", to: "2029-02-17", occasion: TET }, // mùng 1: 13/02/2029
  { from: "2029-09-21", to: "2029-09-22", occasion: MID_AUTUMN },
];

// date: YYYY-MM-DD theo giờ Việt Nam (vnDate).
export function occasionOn(date: string): Occasion | null {
  const lunar = LUNAR.find((item) => date >= item.from && date <= item.to);
  if (lunar) return lunar.occasion;
  const day = date.slice(5);
  return SOLAR.find((item) => day >= item.from && day <= item.to)?.occasion ?? null;
}

// Mùng 1 Tết từng năm (dương lịch), để đếm ngược. Cùng nguồn với bảng LUNAR ở trên.
const TET_DAY = ["2027-02-06", "2028-01-26", "2029-02-13"] as const;
const COUNTDOWN_DAYS = 30;
const dayNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000;

// Số ngày còn lại tới mùng 1 Tết khi đã vào 30 ngày cuối và chưa tới dịp Tết (dịp Tết có lời chào riêng); ngoài khoảng đó: null.
export function daysToTet(date: string): number | null {
  for (const tet of TET_DAY) {
    const left = dayNumber(tet) - dayNumber(date);
    if (left > 0 && left <= COUNTDOWN_DAYS) return left;
  }
  return null;
}

export function vnDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type Piece = { left: number; size: number; fall: number; delay: number; sway: number; spin: number; alpha: number; color: string };

// Cỡ nhỏ nhất và lớn nhất (px) theo hình.
const SIZE: Record<Shape, readonly [number, number]> = { snow: [9, 22], petal: [9, 16], confetti: [7, 12], star: [10, 18] };

// Vị trí, cỡ và nhịp của từng mảnh, tính từ số thứ tự (không dùng Math.random: cùng một lần vào trang luôn ra cùng một cảnh).
export function pieces(occasion: Occasion, count: number): Piece[] {
  const noise = (index: number, salt: number) => {
    const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
    return value - Math.floor(value);
  };
  return Array.from({ length: count }, (_, index) => ({
    left: Math.round(noise(index, 1) * 1000) / 10,
    size: SIZE[occasion.shape][0] + Math.round(noise(index, 2) * (SIZE[occasion.shape][1] - SIZE[occasion.shape][0])),
    fall: 6000 + Math.round(noise(index, 3) * 4200),
    delay: Math.round(noise(index, 4) * 3800),
    // Một phần ba số mảnh ở "xa": mờ hơn, tạo chiều sâu.
    alpha: index % 3 === 0 ? 0.5 : 0.95,
    sway: 12 + Math.round(noise(index, 5) * 28),
    spin: Math.round(noise(index, 6) * 360),
    color: occasion.colors[index % occasion.colors.length],
  }));
}
