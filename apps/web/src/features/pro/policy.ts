// Chính sách gói & nâng cấp (/pro/chinh-sach/, /en/pro/policy/): phần thuần cho trang. Viết theo đúng hành vi của API
// (PaymentService, EntitlementService, AccessTimeline, MaxQuestions, 22/12/2026); giá luôn đọc từ cấu hình (GET /api/pro/plans,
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
      meta: "SteelReed plan policy: Pro, Pro Max, combo and notebooks, renewals, what happens to Pro when you buy Max, daily limits, discount codes and payments.",
      updated: "Updated: 23 December 2026",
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
      changeTitle: (day: string) => `Prices from ${day}`,
      changeLead: (day: string) => `They change at 00:00 on ${day}, Vietnam time. Plans that are not in this table do not change that day.`,
      changeNow: "Now",
      changeNext: (day: string) => `From ${day}`,
      changeEnds: "No longer sold",
      changeItems: (day: string) => [
        `An order created before ${day} keeps its price until it expires (24 hours). Switching to another plan makes a new order at the new price.`,
        "Already have a plan? It runs to the end of the period you paid for, at no extra cost.",
        "Already have Lifetime Pro? You keep it.",
      ],
      examplesTitle: "Worked examples",
      exCase: "Situation",
      exResult: "What you pay / get",
      examples: [
        ["Pro 12 months, just bought → Max 1 month", "You pay the Max price. Max runs 1 month, then all 12 months of Pro resume"],
        ["Pro 3 months, 80 days left → Max 3 months with a discount code", "You pay the Max price after the code. The 80 days resume when Max ends"],
        ["Combo, 80 days of Pro left → Max 1 month", "You pay the Max price. The 80 days resume when Max ends; the notebooks stay yours"],
        ["Gifted Pro 20 days, then paid Pro 60 days → Max 1 month", "All 80 days pause and resume in the same order when Max ends"],
        ["Max with 10 days left → Max 1 month more", "The new month starts when the current Max ends. Paused Pro waits until both are over"],
        ["Lifetime Pro → Max 3 months", "20% off the list price (or the launch offer or code price, if lower). Lifetime Pro stays"],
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
            "Lifetime Pro (sold until 31 December 2026): buying it replaces your time-limited Pro (you now have Pro with no end). Lifetime members keep it; they cannot buy more Pro or the combo, only Max.",
          ],
        },
        {
          id: "upgrade",
          title: "Buying Max when you have Pro",
          items: [
            "The Pro you have left pauses while Max runs and resumes when Max ends, with the same number of days. This holds for every kind of Pro: bought, part of a combo, gifted or granted.",
            "No Pro value is taken off the Max price. You pay the Max price shown, after any discount.",
            "Max includes everything in Pro, so nothing closes while your Pro is paused.",
            "Lifetime Pro stays as it is, and you get 20% off Max.",
            "Buying Max while Max is running adds the new period after the current one.",
          ],
        },
        {
          id: "max-questions",
          title: "Questions only in Pro Max",
          items: [
            "Since 22 December 2026, some hands-on senior questions open only with Pro Max. Pro does not include them.",
            "If you ordered Pro or the combo before 00:00 on 22 December 2026 (Vietnam time) and that order was paid, you keep these questions whenever you have any active Pro: after renewing, after moving to Lifetime Pro, or while gifted Pro runs.",
            "This does not apply if that Pro was revoked by the operator, or to Pro that was only ever gifted or granted.",
          ],
        },
        {
          id: "limits",
          title: "Daily limits",
          items: [
            "Pro and Max: up to 60 different Pro answers a day. Reopening one you already opened that day does not count again.",
            "Up to 200 code runs in 24 hours, lab runs included. AWS labs also have their own limit.",
            "Free account: each day it can try 3 Pro questions, 3 Pro reads (posts or lessons), 3 Pro code exercises and 1 mock interview. The hardest items do not open with a trial.",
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
            "Bought the 7-day plan? For 7 days after paying, what you paid for it counts as a discount on a longer Pro plan, once.",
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
            "Always pay the QR code currently shown.",
          ],
        },
        {
          id: "refunds",
          title: "Payments and refunds",
          items: [
            "When your bank reports the transfer with the right amount and memo, the order is confirmed automatically, usually within a minute, and you get an email.",
            "Payments are final; the site does not promise refunds.",
            `Paid twice or by mistake (wrong amount or memo)? Email ${email} with the order code within 7 days; each case is looked at individually.`,
            "Pro revoked for abuse (account sharing, bulk copying), or lost when an account is locked for swearing at Otto after a warning, is not refunded. Deleting your account forfeits any Pro or Max time left and your notebooks, with no refund.",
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
          items: ["Bought once, yours for good. Deleting your account deletes them too. Not included in Pro or Max, and not affected by buying Max or by Pro ending."],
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
    meta: "Chính sách gói SteelReed: Pro, Pro Max, combo và sổ tay, gia hạn, Pro tạm dừng khi mua Max, giới hạn mỗi ngày, mã giảm giá và thanh toán.",
    updated: "Cập nhật: 23/12/2026",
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
    changeTitle: (day: string) => `Giá từ ${day}`,
    changeLead: (day: string) => `Đổi lúc 00:00 ngày ${day}, giờ Việt Nam. Gói không có trong bảng thì không đổi giá ngày này.`,
    changeNow: "Hiện tại",
    changeNext: (day: string) => `Từ ${day}`,
    changeEnds: "Ngừng bán",
    changeItems: (day: string) => [
      `Đơn tạo trước ${day} giữ giá lúc tạo tới khi hết hạn (24 giờ). Đổi sang gói khác là đơn mới, tính giá mới.`,
      "Đang có gói: dùng tới hết kỳ đã trả, không phải trả thêm.",
      "Đã có Pro trọn đời: giữ nguyên.",
    ],
    examplesTitle: "Ví dụ tính sẵn",
    exCase: "Trường hợp",
    exResult: "Bạn trả / nhận",
    examples: [
      ["Pro 12 tháng vừa mua → Max 1 tháng", "Trả giá Max. Max chạy 1 tháng, rồi đủ 12 tháng Pro chạy tiếp"],
      ["Pro 3 tháng còn 80 ngày → Max 3 tháng có mã giảm giá", "Trả giá Max sau khi áp mã. 80 ngày Pro chạy tiếp khi Max hết"],
      ["Combo còn 80 ngày Pro → Max 1 tháng", "Trả giá Max. 80 ngày Pro chạy tiếp khi Max hết; sổ tay vẫn là của bạn"],
      ["Pro được tặng 20 ngày, nối tiếp Pro đã mua 60 ngày → Max 1 tháng", "Cả 80 ngày tạm dừng, chạy tiếp đúng thứ tự khi Max hết"],
      ["Max còn 10 ngày → mua thêm Max 1 tháng", "Tháng mới bắt đầu khi Max hiện tại hết. Pro đang tạm dừng chờ tới khi hết cả hai"],
      ["Pro trọn đời → Max 3 tháng", "Giảm 20% giá niêm yết (hoặc giá ra mắt, giá theo mã nếu thấp hơn). Pro trọn đời giữ nguyên"],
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
          "Pro trọn đời (bán tới hết 31/12/2026): mua xong thì Pro có thời hạn được thay bằng trọn đời. Đã có trọn đời thì giữ nguyên, không mua thêm Pro hay combo được, chỉ mua Max.",
        ],
      },
      {
        id: "nang-cap",
        title: "Đang có Pro mà mua Max",
        items: [
          "Phần Pro còn lại tạm dừng khi Max chạy, Max hết thì chạy tiếp đủ số ngày. Áp dụng cho mọi loại Pro: tự mua, trong combo, được tặng hay được cấp.",
          "Tiền Pro không trừ vào giá Max. Bạn trả đúng giá Max đang hiện, sau giảm giá nếu có.",
          "Max gồm mọi thứ của Pro, nên trong lúc Pro tạm dừng không có gì bị đóng lại.",
          "Pro trọn đời giữ nguyên, và bạn được giảm 20% giá Max.",
          "Mua thêm Max khi Max đang chạy: kỳ mới nối sau kỳ hiện tại.",
        ],
      },
      {
        id: "cau-max",
        title: "Câu chỉ có ở Pro Max",
        items: [
          "Từ 22/12/2026, một số câu thực chiến senior chỉ mở với Pro Max. Pro không gồm các câu này.",
          "Bạn đặt mua Pro hay combo trước 00:00 ngày 22/12/2026 (giờ Việt Nam) và đơn đó đã được thanh toán: bạn giữ quyền đọc các câu này mỗi khi đang có Pro, kể cả khi gia hạn, lên trọn đời hay dùng Pro được tặng.",
          "Không áp dụng nếu Pro đó bị người vận hành thu hồi, hoặc nếu bạn chỉ có Pro được tặng hay được cấp.",
        ],
      },
      {
        id: "gioi-han",
        title: "Giới hạn mỗi ngày",
        items: [
          "Pro và Max: tối đa 60 đáp án Pro khác nhau mỗi ngày. Mở lại câu đã mở trong ngày không tính thêm.",
          "Tối đa 200 lượt chạy code trong 24 giờ, tính cả lab. Lab AWS có thêm giới hạn riêng.",
          "Tài khoản miễn phí: mỗi ngày thử được 3 câu Pro, 3 bài đọc Pro (bài viết hoặc bài học), 3 bài code Pro và 1 buổi phỏng vấn thử. Các bài khó nhất không mở bằng lượt thử.",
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
          "Đã mua gói 7 ngày: trong 7 ngày từ lúc trả, số tiền đó được tính là một mức giảm khi mua gói Pro dài hơn, dùng một lần.",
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
          "Luôn chuyển theo QR đang hiện.",
        ],
      },
      {
        id: "hoan-tien",
        title: "Thanh toán và hoàn tiền",
        items: [
          "Khi ngân hàng báo tiền về đúng số tiền và nội dung, đơn được xác nhận tự động, thường trong khoảng một phút, và bạn nhận email.",
          "Thanh toán là cuối cùng, site không cam kết hoàn tiền.",
          `Chuyển trùng hay chuyển nhầm (sai số tiền, sai nội dung)? Gửi email tới ${email} kèm mã đơn trong 7 ngày; mỗi trường hợp được xem xét riêng.`,
          "Pro bị thu hồi vì lạm dụng (dùng chung tài khoản, chép hàng loạt), hay mất do tài khoản bị khoá vì chửi thề với Otto sau khi đã được cảnh cáo, không được hoàn. Xoá tài khoản thì thời hạn Pro, Max còn lại và sổ tay đã mua bị huỷ, không hoàn tiền.",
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
        items: ["Mua một lần, dùng vĩnh viễn. Xoá tài khoản thì mất cả sổ tay. Không nằm trong Pro hay Max, không bị ảnh hưởng khi mua Max hay khi Pro hết."],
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
