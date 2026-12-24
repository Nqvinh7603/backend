// Dịp lễ có hiệu ứng rơi lúc vào trang (chủ dự án 24/12/2026: "bùa thêm hiệu ứng Noel, các dịp lễ tại Việt Nam khi vào web").
// Ngày tính theo giờ Việt Nam. Lễ âm lịch ghi sẵn ngày dương cho từng năm; hết bảng thì dịp đó không hiện cho tới khi thêm năm mới.
// Tết 2030 lịch Việt Nam lệch lịch Trung Quốc một ngày, nên bảng dừng ở 2029; thêm năm thì tra lịch Việt Nam.

export type Shape = "snow" | "petal" | "confetti" | "star";
export type Occasion = { code: string; shape: Shape; colors: readonly string[] };

const SNOW = ["#a8bfe3", "#c9d7ee"] as const; // nền trắng: tuyết phải ngả xanh xám mới thấy; nền tối đổi sang trắng trong season.css
const BLOSSOM = ["#f2c230", "#f4a7bd"] as const; // mai vàng, đào hồng
const PINK = ["#f4a7bd", "#f7c4d2"] as const;
const FLAG = ["#d9342b", "#f2b705"] as const;
const GOLD = ["#f2b705", "#f6cf58"] as const;

// Dương lịch, lặp mỗi năm: [từ, tới] dạng MM-DD, tính cả hai đầu.
const SOLAR: readonly { from: string; to: string; occasion: Occasion }[] = [
  { from: "01-01", to: "01-01", occasion: { code: "new-year", shape: "confetti", colors: FLAG } },
  { from: "03-08", to: "03-08", occasion: { code: "women-day", shape: "petal", colors: PINK } },
  { from: "04-30", to: "05-01", occasion: { code: "reunification", shape: "confetti", colors: FLAG } },
  { from: "09-02", to: "09-02", occasion: { code: "national-day", shape: "confetti", colors: FLAG } },
  { from: "10-20", to: "10-20", occasion: { code: "vn-women-day", shape: "petal", colors: PINK } },
  { from: "11-20", to: "11-20", occasion: { code: "teachers-day", shape: "petal", colors: BLOSSOM } },
  { from: "12-20", to: "12-25", occasion: { code: "noel", shape: "snow", colors: SNOW } },
  { from: "12-31", to: "12-31", occasion: { code: "new-year", shape: "confetti", colors: FLAG } },
];

// Âm lịch: [từ, tới] dạng YYYY-MM-DD. Tết: từ 27 tháng Chạp tới mùng 5. Trung thu: 14 và 15 tháng Tám.
const TET: Occasion = { code: "tet", shape: "petal", colors: BLOSSOM };
const MID_AUTUMN: Occasion = { code: "mid-autumn", shape: "star", colors: GOLD };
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

export function vnDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type Piece = { left: number; size: number; fall: number; delay: number; sway: number; spin: number; color: string };

// Vị trí, cỡ và nhịp của từng mảnh, tính từ số thứ tự (không dùng Math.random: cùng một lần vào trang luôn ra cùng một cảnh).
export function pieces(occasion: Occasion, count: number): Piece[] {
  const noise = (index: number, salt: number) => {
    const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
    return value - Math.floor(value);
  };
  return Array.from({ length: count }, (_, index) => ({
    left: Math.round(noise(index, 1) * 1000) / 10,
    size: 6 + Math.round(noise(index, 2) * 6),
    fall: 5200 + Math.round(noise(index, 3) * 3600),
    delay: Math.round(noise(index, 4) * 2600),
    sway: 12 + Math.round(noise(index, 5) * 28),
    spin: Math.round(noise(index, 6) * 360),
    color: occasion.colors[index % occasion.colors.length],
  }));
}
