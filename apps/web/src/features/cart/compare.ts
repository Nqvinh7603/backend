import { AI_ANSWERS_PER_DAY as AI, DAILY_LIMITS, MAX_CONTENT, OTTO_PER_DAY } from "@/features/pro/limits";
import { formatVnd } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import type { CartKind, CartProduct } from "./products";

// Bảng so sánh trong giỏ hàng: món đang chọn đứng cạnh các món người mua hay phân vân. Hàm thuần: giá lấy từ các món đang bán,
// số lượt lấy từ features/pro/limits.ts, nên bảng này không lệch với trang gói và với API.
export type RowId = "courses" | "senior" | "reviewPr" | "labs" | "ai" | "otto" | "answers" | "learn" | "notebooks" | "books" | "each" | "keepBooks" | "pro" | "thisCourse" | "otherCourses";
export type CompareRow = { id: RowId; label: string; cells: (boolean | string)[] };
export type CompareTable = { title: string; lead: string; columns: CartProduct[]; rows: CompareRow[] };

const DEFAULT_MONTHS = 3;

const TEXT = {
  vi: {
    tiers: { title: "Pro hay Pro Max?", lead: "Pro đủ để ôn câu hỏi và bài tập. Pro Max thêm khoá học, review code và xử lý sự cố." },
    combo: { title: "Mua riêng hay mua combo?", lead: (sum: string, saved: string) => `Mua riêng Pro và trọn bộ sổ tay hết ${sum}. Combo rẻ hơn ${saved}.`, plain: "Combo gồm Pro và trọn bộ sổ tay trong một đơn." },
    course: { title: "Mua lẻ khoá này hay lấy Pro Max?", lead: "Chỉ cần một khoá thì mua lẻ, dùng mãi. Muốn học nhiều khoá và ôn phỏng vấn thì Pro Max gồm hết." },
    notebook: { title: "Một cuốn, trọn bộ hay combo?", lead: "Trọn bộ rẻ hơn hẳn mua từng cuốn. Combo có thêm gói Pro." },
    courses: "Khoá học thực chiến",
    senior: "Câu hỏi thực chiến senior",
    reviewPr: "Review PR do AI viết",
    labs: "Lab xử lý sự cố",
    ai: "AI chấm câu trả lời",
    otto: "Hỏi Otto",
    answers: "Đáp án câu hỏi Pro",
    learn: "Bài viết, bài học, bài tập Pro",
    notebooks: "Sổ tay lý thuyết",
    separate: "Mua riêng",
    allCourses: "Có hết trong gói",
    trials: (n: number) => `${n} bài thử`,
    daily: "Lượt thử mỗi ngày",
    allPr: `Cả ${MAX_CONTENT.reviewPr} bài`,
    allLabs: `Cả ${MAX_CONTENT.incidentLabs} lab`,
    aDay: (n: number) => `${n} câu/ngày`,
    upTo: (n: number) => `Tới ${n} câu/ngày`,
    messages: (n: number) => `${n} tin/ngày`,
    allBooks: (n: number) => `Đủ ${n} cuốn, dùng mãi`,
    books: "Số cuốn",
    count: (n: number) => `${n} cuốn`,
    each: "Tính ra mỗi cuốn",
    keepBooks: "Thời hạn đọc sổ tay",
    forever: "Dùng mãi",
    pro: "Gói Pro",
    months: (n: number) => `${n} tháng`,
    thisCourse: "Khoá này",
    whileActive: "Khi gói còn hạn",
    otherCourses: "Các khoá khác",
  },
  en: {
    tiers: { title: "Pro or Pro Max?", lead: "Pro covers the questions and exercises. Pro Max adds courses, code review and incidents." },
    combo: { title: "Separately or as a combo?", lead: (sum: string, saved: string) => `Pro and all notebooks cost ${sum} separately. The combo saves ${saved}.`, plain: "The combo has Pro and all notebooks in one order." },
    course: { title: "This course or Pro Max?", lead: "For one course, buy it and keep it. For several courses and interview practice, Pro Max includes them all." },
    notebook: { title: "One notebook, all of them or the combo?", lead: "The full set costs far less than buying each one. The combo adds a Pro plan." },
    courses: "Hands-on courses",
    senior: "Hands-on senior questions",
    reviewPr: "Review of AI-written PRs",
    labs: "Incident labs",
    ai: "AI-graded answers",
    otto: "Ask Otto",
    answers: "Answers to Pro questions",
    learn: "Pro posts, lessons, exercises",
    notebooks: "Theory notebooks",
    separate: "Sold separately",
    allCourses: "All included",
    trials: (n: number) => (n === 1 ? "1 trial" : `${n} trials`),
    daily: "Daily trials",
    allPr: `All ${MAX_CONTENT.reviewPr}`,
    allLabs: `All ${MAX_CONTENT.incidentLabs}`,
    aDay: (n: number) => `${n} a day`,
    upTo: (n: number) => `Up to ${n} a day`,
    messages: (n: number) => `${n} messages a day`,
    allBooks: (n: number) => `All ${n}, yours for good`,
    books: "Notebooks",
    count: (n: number) => `${n}`,
    each: "Price per notebook",
    keepBooks: "How long you can read them",
    forever: "For good",
    pro: "Pro plan",
    months: (n: number) => (n === 1 ? "1 month" : `${n} months`),
    thisCourse: "This course",
    whileActive: "While the plan runs",
    otherCourses: "Other courses",
  },
} as const;

// Món của một loại có thời hạn gần nhất với món đang xem (Pro 7 ngày đứng cạnh Max 1 tháng, Pro 3 tháng cạnh Max 3 tháng).
export function nearest(products: CartProduct[], kind: CartKind, months: number): CartProduct | undefined {
  return products
    .filter((item) => item.kind === kind && !item.isForever)
    .sort((a, b) => Math.abs(a.months - months) - Math.abs(b.months - months) || a.price - b.price)[0];
}

type Column = { product: CartProduct | undefined; cells: (boolean | string)[] };

function table(text: { title: string; lead: string }, labels: Record<RowId, string>, ids: RowId[], columns: Column[]): CompareTable | null {
  const shown = columns.filter((column): column is Column & { product: CartProduct } => Boolean(column.product));
  if (shown.length < 2) return null;
  return { ...text, columns: shown.map((column) => column.product), rows: ids.map((id, row) => ({ id, label: labels[id], cells: shown.map((column) => column.cells[row]) })) };
}

// isFullSet false: đã có vài cuốn nên giá trọn bộ chỉ còn phần chưa có, không chia ra giá mỗi cuốn được.
// current null: giỏ trống, so hai gói 3 tháng. Chưa đủ hai món để đặt cạnh nhau thì null.
export function compareFor(locale: Locale, products: CartProduct[], current: CartProduct | null, isFullSet = true): CompareTable | null {
  const t = TEXT[locale];
  const kind = current?.kind ?? "pro";
  const months = current ? current.months : DEFAULT_MONTHS;
  const pick = (want: CartKind, near = months) => (current?.kind === want ? current : nearest(products, want, near));
  const allBooks = products.find((item) => item.notebook === "all");
  const bookCount = products.filter((item) => item.kind === "notebook" && item !== allBooks).length;
  const combo = products.find((item) => item.kind === "combo");

  if (kind === "pro" || kind === "max")
    return table(
      t.tiers,
      t,
      ["courses", "reviewPr", "labs", "senior", "ai", "otto", "answers", "learn"],
      [
        { product: pick("pro"), cells: [t.separate, t.trials(3), t.trials(3), false, t.aDay(AI.pro), t.messages(OTTO_PER_DAY.pro), t.upTo(DAILY_LIMITS.proAnswers), true] },
        { product: pick("max"), cells: [t.allCourses, t.allPr, t.allLabs, true, t.aDay(AI.max), t.messages(OTTO_PER_DAY.max), t.upTo(DAILY_LIMITS.proAnswers), true] },
      ],
    );
  if (kind === "course")
    return table(
      t.course,
      t,
      ["thisCourse", "otherCourses", "answers", "learn", "reviewPr", "labs", "ai"],
      [
        { product: current!, cells: [t.forever, t.separate, t.daily, t.daily, t.trials(1), t.trials(1), t.aDay(AI.free)] },
        { product: nearest(products, "max", 1), cells: [t.whileActive, t.allCourses, t.upTo(DAILY_LIMITS.proAnswers), true, t.allPr, t.allLabs, t.aDay(AI.max)] },
      ],
    );
  if (kind === "combo") {
    const pro = nearest(products, "pro", months);
    const saved = pro && allBooks && pro.months === months ? pro.price + allBooks.price - current!.price : 0;
    return table(
      { title: t.combo.title, lead: saved > 0 ? t.combo.lead(formatVnd(pro!.price + allBooks!.price), formatVnd(saved)) : t.combo.plain },
      t,
      ["pro", "notebooks"],
      [
        { product: current!, cells: [t.months(months), t.allBooks(bookCount)] },
        { product: pro, cells: [pro?.term ?? false, false] },
        { product: allBooks, cells: [false, t.allBooks(bookCount)] },
      ],
    );
  }
  const single = current!.notebook === "all" ? undefined : current!;
  const books = table(
    t.notebook,
      t,
      ["books", "each", "keepBooks", "pro"],
    [
      { product: single, cells: [t.count(1), single ? formatVnd(single.price) : false, t.forever, false] },
      { product: allBooks, cells: [t.count(bookCount), allBooks && bookCount ? formatVnd(Math.round(allBooks.price / bookCount / 1000) * 1000) : false, t.forever, false] },
      { product: combo, cells: [t.count(bookCount), false, t.forever, combo ? t.months(combo.months) : false] },
    ],
  );
  return books && !isFullSet ? { ...books, rows: books.rows.filter((row) => row.id !== "each") } : books;
}

// "Thêm 200.000đ" / "Bớt 80.000đ": chênh so với món đang nằm trong giỏ.
export function priceGap(locale: Locale, product: CartProduct, current: CartProduct | null): string | null {
  const gap = current ? product.price - current.price : 0;
  if (!gap) return null;
  const money = formatVnd(Math.abs(gap));
  return locale === "vi" ? `${gap > 0 ? "Thêm" : "Bớt"} ${money}` : `${money} ${gap > 0 ? "more" : "less"}`;
}

// "10 câu/ngày" / "Đủ 7 cuốn, dùng mãi" / "14.000đ": tách con số ra để in to. Không có số thì null.
export function splitNumber(value: string): { before: string; number: string; after: string } | null {
  const match = /^(\D*?)(\d[\d.]*đ?)(.*)$/.exec(value);
  return match && { before: match[1].trim(), number: match[2], after: match[3].trim() };
}
