// Chính sách gói & nâng cấp (/pro/chinh-sach/, /en/pro/policy/): phần thuần cho trang. Viết theo đúng hành vi của API
// (PaymentService, MaxCredit, EntitlementService, 12/12/2026); giá luôn đọc từ cấu hình (GET /api/pro/plans,
// /api/notebooks/catalog), không chép cứng vào chữ.
import type { LaunchedFeatures } from "@/features/access/server/launched-features";
import { localePath, type Locale } from "@/lib/i18n";
import { formatVnd, isMaxPlan, planOrder, type ProCombo, type ProPlan } from "./types";

export const POLICY_SLUGS: Record<Locale, string> = { vi: "/pro/chinh-sach/", en: "/pro/policy/" };

export function policyPath(locale: Locale) {
  return localePath(locale, POLICY_SLUGS[locale]);
}

// Mục "AI phỏng vấn thử" chỉ hiện khi cờ aiInterview đã ra mắt (danh sách members của /api/features/launched gồm cả
// everyone). Chưa có cờ, chưa ra mắt hay không hỏi được API: ẩn, không hứa tính năng chưa có.
export const AI_INTERVIEW_FLAG = "aiInterview";

export function showAiInterview(launched: LaunchedFeatures | null) {
  return Boolean(launched?.members.includes(AI_INTERVIEW_FLAG) || launched?.everyone.includes(AI_INTERVIEW_FLAG));
}

export type NotebookPrices = { min: number; max: number; all: number | null };

// Giá sổ tay từ /api/notebooks/catalog: rẻ nhất – đắt nhất mỗi cuốn, và trọn bộ (null khi không có).
export function notebookPrices(catalog: { notebooks?: { priceVnd: number }[]; combo?: { priceVnd: number } | null } | null): NotebookPrices | null {
  const prices = (catalog?.notebooks ?? []).map((n) => n.priceVnd).filter((p) => Number.isFinite(p) && p > 0);
  if (prices.length === 0) return null;
  return { min: Math.min(...prices), max: Math.max(...prices), all: catalog?.combo?.priceVnd ?? null };
}

export type PriceRow = { name: string; price: string; note?: string };

// Bảng giá: Pro (ngắn → dài, trọn đời cuối), Max (kèm giá ra mắt nếu đang có), combo, sổ tay.
export function priceRows(locale: Locale, plans: ProPlan[] | null, combo: ProCombo | null, notebooks: NotebookPrices | null): PriceRow[] {
  const t = policyStrings(locale);
  const rows: PriceRow[] = [];
  const sorted = [...(plans ?? [])].sort((a, b) => Number(isMaxPlan(a)) - Number(isMaxPlan(b)) || planOrder(a, b));
  for (const plan of sorted) {
    const launch = plan.maxDiscount?.kind === "launch" ? plan.maxDiscount : null;
    const promo = !launch && plan.promo && plan.promo.priceVnd < plan.priceVnd ? plan.promo : null;
    const note = launch ? t.launchNote(formatVnd(launch.priceVnd), launch.percentOff ?? null, launch.endsAt ?? null) : promo ? t.promoNote(formatVnd(promo.priceVnd)) : undefined;
    rows.push({ name: plan.name, price: formatVnd(plan.priceVnd), note });
  }
  if (combo) rows.push({ name: combo.name, price: formatVnd(combo.priceVnd), note: t.comboNote });
  if (notebooks) {
    rows.push({ name: t.notebookEach, price: notebooks.min === notebooks.max ? formatVnd(notebooks.min) : `${formatVnd(notebooks.min)} – ${formatVnd(notebooks.max)}`, note: t.notebookNote });
    if (notebooks.all) rows.push({ name: t.notebookAll, price: formatVnd(notebooks.all), note: t.notebookAllNote });
  }
  return rows;
}

function shortDate(locale: Locale, iso: string) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(d);
}

export type PolicySection = { id: string; title: string; items: string[] };

export function policyStrings(locale: Locale) {
  if (locale === "en") {
    return {
      title: "Plan & upgrade policy",
      lead: "How plans, renewals, upgrades, discounts and payments work. Short version, matching what the site actually does.",
      meta: "SteelReed plan policy: Pro, Pro Max, combo and notebooks, renewals, upgrading Pro to Max with credit, discount codes and payments.",
      updated: "Updated: 12 December 2026",
      pricesTitle: "Plans and current prices",
      pricesEmpty: "Prices could not be loaded right now; see the Plans page.",
      plansLink: "Plans page",
      colPlan: "Plan",
      colPrice: "List price",
      colNote: "Note",
      launchNote: (price: string, percent: number | null, endsAt: string | null) => `Launch offer${percent ? ` −${percent}%` : ""}: ${price}${endsAt ? ` until ${shortDate("en", endsAt)}` : ""}`,
      promoNote: (price: string) => `Promo: ${price} while it lasts`,
      comboNote: "Pro 3 months + all notebooks, one fixed price, no discount codes",
      notebookEach: "Notebook (each)",
      notebookNote: "One-time purchase, yours for good",
      notebookAll: "All 7 notebooks",
      notebookAllNote: "Notebooks you already own are deducted",
      examplesTitle: "Worked examples",
      exCase: "Situation",
      exResult: "What you pay / get",
      examples: [
        ["Paid Pro 3 months 79,000đ 10 days ago → Max 3 months at the launch price 174,000đ", "Credit 79,000 × 80 ÷ 90 = 70,222đ → you pay 103,778đ"],
        ["Paid the combo 179,000đ 10 days ago → Max 3 months at 174,000đ (list prices Pro 3 months 109,000đ, all notebooks 99,000đ)", "Pro part 179,000 × 109 ÷ 208 = 93,802đ; credit 93,802 × 80 ÷ 90 = 83,379đ → you pay 90,621đ; notebooks stay"],
        ["Gifted Pro, 50 days left → Max 1 month 99,000đ", "You pay 99,000đ; the 50 days resume when Max ends"],
        ["Lifetime Pro → Max 3 months 249,000đ", "−20% = 199,000đ (during the launch offer the lower price, 174,000đ, applies)"],
        ["Credit larger than the Max price", "You pay 1,000đ; the rest is not refunded"],
      ] as [string, string][],
      aiTitle: "AI mock interview",
      sections: (email: string): PolicySection[] => [
        {
          id: "renew",
          title: "Renewing and buying more",
          items: [
            "Same plan again: the new period is added after the current one, nothing is lost.",
            "No auto-renewal: one payment per period, no recurring charge. When it ends you are a regular member again.",
            "Buying Pro while Max runs: the Pro is queued and starts after Max (and after any Pro already paused under Max).",
            "Lifetime Pro: buying it replaces your time-limited Pro (you now have Pro with no end). Lifetime members cannot buy more Pro or the combo, only Max.",
          ],
        },
        {
          id: "upgrade",
          title: "Upgrading Pro → Max",
          items: [
            "Paid Pro left is turned into money and taken off the Max price: amount paid × days left ÷ days bought, rounded down. The Pro credited this way is used up when Max starts.",
            "Pro + notebooks combo: only its Pro part counts, combo price × Pro 3-month list price ÷ (Pro 3-month list price + all-notebooks list price), using today's list prices (orders do not store them). Then the same days-left rule. The notebooks stay yours.",
            "Gifted, invite, referral, contributor or admin-granted Pro (and bonus months) is not credited. It is paused while Max runs and resumes right after.",
            "Lifetime Pro: no credit, 20% off Max instead.",
            "The credit comes off after the discount, and the price never goes below 1,000đ. Any credit left over is not refunded.",
          ],
        },
        {
          id: "downgrade",
          title: "Going back from Max to Pro",
          items: ["There is no downgrade. Max runs to the end of its period, then any paused Pro resumes."],
        },
        {
          id: "discounts",
          title: "Discount codes and offers",
          items: [
            "One code per order. Discounts do not stack: the order takes the lowest of list price, promo, your code and the lifetime-member price.",
            "Upgrade credit is taken off after that discount.",
            "The combo never takes a code or promo.",
            "Launch offers show their end date in the price table above and at checkout.",
          ],
        },
        {
          id: "orders",
          title: "Pending orders and old QR codes",
          items: [
            "An unpaid order stays open for 24 hours and keeps the price it was created with.",
            "Paid an older QR code (an order that was replaced or expired) with its exact amount? It is honoured for that order's plan and price; nothing is lost. A different amount is matched by hand.",
            "An open Max order with upgrade credit is re-priced when your Pro changes or a day goes by (fewer days left). Always pay the QR code currently shown.",
          ],
        },
        {
          id: "refunds",
          title: "Payments and refunds",
          items: [
            "Payments are final: we do not promise refunds.",
            `Paid twice or by mistake (wrong amount or memo)? Email ${email} with the order code within 7 days; each case is looked at individually.`,
            "Pro revoked for abuse (account sharing, bulk copying) is not refunded. Deleting your account forfeits any time left.",
          ],
        },
        {
          id: "gifts",
          title: "Gifted Pro",
          items: ["Buying or upgrading never takes gifted Pro away: at most it is paused while Max runs. Only abuse, as set out in the Terms, can lead to it being revoked."],
        },
        {
          id: "notebooks",
          title: "Notebooks",
          items: ["Bought once, yours for good. Not included in Pro or Max and never affected by upgrades or by Pro ending."],
        },
      ],
      aiItems: [
        "Graded answers per day: guest 0, free member 2, Pro 10, Max 30 (reset at midnight Vietnam time).",
        "It may pause for everyone when the month's budget runs out.",
        "Refused or failed gradings do not use up your quota.",
      ],
      termsLine: "See also the",
      termsLink: "Terms of use",
    };
  }
  return {
    title: "Chính sách gói & nâng cấp",
    lead: "Gói, gia hạn, nâng cấp, mã giảm giá và thanh toán hoạt động thế nào. Bản ngắn, đúng như site đang chạy.",
    meta: "Chính sách gói SteelReed: Pro, Pro Max, combo và sổ tay, gia hạn, nâng Pro lên Max được trừ tiền, mã giảm giá và thanh toán.",
    updated: "Cập nhật: 12/12/2026",
    pricesTitle: "Các gói và giá hiện tại",
    pricesEmpty: "Chưa tải được giá, xem ở trang Gói.",
    plansLink: "trang Gói",
    colPlan: "Gói",
    colPrice: "Giá niêm yết",
    colNote: "Ghi chú",
    launchNote: (price: string, percent: number | null, endsAt: string | null) => `Ưu đãi ra mắt${percent ? ` −${percent}%` : ""}: ${price}${endsAt ? ` đến ${shortDate("vi", endsAt)}` : ""}`,
    promoNote: (price: string) => `Khuyến mãi: ${price} khi còn suất`,
    comboNote: "Pro 3 tháng + trọn bộ sổ tay, một giá, không nhận mã",
    notebookEach: "Sổ tay (mỗi cuốn)",
    notebookNote: "Mua một lần, dùng mãi",
    notebookAll: "Trọn bộ 7 sổ tay",
    notebookAllNote: "Sổ đã có được trừ khỏi giá",
    examplesTitle: "Ví dụ tính sẵn",
    exCase: "Trường hợp",
    exResult: "Bạn trả / nhận",
    examples: [
      ["Pro 3 tháng 79.000đ mua 10 ngày trước → Max 3 tháng giá ra mắt 174.000đ", "Trừ 79.000 × 80 ÷ 90 = 70.222đ → trả 103.778đ"],
      ["Combo 179.000đ mua 10 ngày trước → Max 3 tháng 174.000đ (giá niêm yết Pro 3 tháng 109.000đ, trọn bộ sổ 99.000đ)", "Phần Pro 179.000 × 109 ÷ 208 = 93.802đ; trừ 93.802 × 80 ÷ 90 = 83.379đ → trả 90.621đ; sổ tay giữ nguyên"],
      ["Pro được tặng còn 50 ngày → Max 1 tháng 99.000đ", "Trả 99.000đ; 50 ngày Pro chạy tiếp khi Max hết"],
      ["Pro trọn đời → Max 3 tháng 249.000đ", "−20% còn 199.000đ (đang có ưu đãi ra mắt thì lấy giá thấp hơn, 174.000đ)"],
      ["Tiền trừ lớn hơn giá Max", "Trả 1.000đ; phần dư không hoàn"],
    ] as [string, string][],
    aiTitle: "AI phỏng vấn thử",
    sections: (email: string): PolicySection[] => [
      {
        id: "gia-han",
        title: "Gia hạn và mua thêm",
        items: [
          "Mua lại cùng gói: thời gian mới cộng nối tiếp sau kỳ đang có, không mất ngày nào.",
          "Không tự gia hạn: trả một lần cho cả kỳ, không trừ tiền định kỳ. Hết kỳ thì về thành viên thường.",
          "Mua Pro khi đang có Max: Pro xếp hàng, bắt đầu sau khi Max hết (và sau phần Pro đang tạm dừng vì Max).",
          "Pro trọn đời: mua xong thì Pro có thời hạn được thay bằng trọn đời. Đã có trọn đời thì không mua thêm Pro hay combo được, chỉ mua Max.",
        ],
      },
      {
        id: "nang-cap",
        title: "Nâng Pro → Max",
        items: [
          "Pro trả phí còn lại được quy ra tiền và trừ vào giá Max: số tiền đã trả × số ngày còn lại ÷ số ngày đã mua, làm tròn xuống. Pro đã quy đổi thì dùng hết khi Max bắt đầu.",
          "Combo Pro + sổ tay: chỉ tính phần Pro, = giá combo × giá niêm yết Pro 3 tháng ÷ (giá niêm yết Pro 3 tháng + giá niêm yết trọn bộ sổ), theo giá niêm yết hiện tại (đơn không lưu giá này). Sau đó tính theo ngày còn lại như trên. Sổ tay vẫn là của bạn.",
          "Pro được tặng, mời bạn, giới thiệu, đóng góp hay quản trị cấp (và tháng thưởng) không được quy đổi. Phần đó tạm dừng trong lúc Max chạy và chạy tiếp ngay khi Max hết.",
          "Pro trọn đời: không quy đổi, thay vào đó được giảm 20% giá Max.",
          "Tiền quy đổi trừ sau khi đã giảm giá, và giá không xuống dưới 1.000đ. Phần dư không hoàn.",
        ],
      },
      {
        id: "ha-goi",
        title: "Hạ Max → Pro",
        items: ["Không có hạ gói. Max chạy hết kỳ, rồi phần Pro đang tạm dừng (nếu có) chạy tiếp."],
      },
      {
        id: "ma-giam-gia",
        title: "Mã giảm giá và ưu đãi",
        items: [
          "Mỗi đơn một mã. Giảm giá không cộng dồn: đơn lấy giá thấp nhất trong giá niêm yết, khuyến mãi, mã của bạn và giá cho thành viên trọn đời.",
          "Tiền quy đổi khi nâng cấp trừ sau mức giảm đó.",
          "Combo không nhận mã hay khuyến mãi.",
          "Ưu đãi ra mắt ghi ngày hết ở bảng giá trên và ở trang thanh toán.",
        ],
      },
      {
        id: "don-cho",
        title: "Đơn chờ thanh toán và QR cũ",
        items: [
          "Đơn chưa trả mở trong 24 giờ và giữ giá lúc tạo.",
          "Lỡ chuyển đúng số tiền theo QR cũ (đơn đã bị thay hay hết hạn)? Vẫn được ghi nhận cho gói và giá của đơn đó, không mất. Chuyển lệch số tiền thì được đối soát bằng tay.",
          "Đơn Max có trừ tiền Pro được tính lại khi Pro của bạn thay đổi hoặc qua ngày (còn ít ngày hơn). Luôn chuyển theo QR đang hiện.",
        ],
      },
      {
        id: "hoan-tien",
        title: "Thanh toán và hoàn tiền",
        items: [
          "Thanh toán là cuối cùng: site không cam kết hoàn tiền.",
          `Chuyển trùng hay chuyển nhầm (sai số tiền, sai nội dung)? Gửi email tới ${email} kèm mã đơn trong 7 ngày; mỗi trường hợp được xem xét riêng.`,
          "Pro bị thu hồi vì lạm dụng (dùng chung tài khoản, chép hàng loạt) không được hoàn. Xoá tài khoản thì thời gian còn lại bị huỷ.",
        ],
      },
      {
        id: "pro-tang",
        title: "Pro được tặng",
        items: ["Mua hay nâng gói không bao giờ lấy mất Pro được tặng: nhiều nhất là tạm dừng trong lúc Max chạy. Chỉ lạm dụng, theo Điều khoản, mới có thể bị thu hồi."],
      },
      {
        id: "so-tay",
        title: "Sổ tay",
        items: ["Mua một lần, dùng vĩnh viễn. Không nằm trong Pro hay Max, không bị ảnh hưởng khi nâng gói hay khi Pro hết."],
      },
    ],
    aiItems: [
      "Số câu trả lời được chấm mỗi ngày: khách 0, thành viên miễn phí 2, Pro 10, Max 30 (đếm lại từ 0 giờ, giờ Việt Nam).",
      "Có thể tạm dừng với mọi người khi hết ngân sách của tháng.",
      "Lượt bị từ chối hay lỗi không trừ vào số lượt.",
    ],
    termsLine: "Xem thêm",
    termsLink: "Điều khoản sử dụng",
  };
}
