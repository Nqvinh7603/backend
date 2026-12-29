"use client";

import { useState } from "react";
import { BandPanel } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type DemoText = Record<"tab" | "label" | "tests" | "ask" | "accept" | "block" | "wrong" | "right", string>;
type DemoLine = { sign: string; code: string; isBug?: boolean };

// Hình trung tâm khoá Git: một đoạn diff của agent, test xanh, và một lỗi thật (yêu cầu "từ 300.000đ", code viết "lớn hơn").
// Bấm chọn thì hiện vì sao. Là bài tập của chương 3, viết lại bằng Java cho ngắn.
const TEXT = {
  vi: {
    tab: "Yêu cầu: miễn phí ship cho đơn từ 300.000đ",
    label: "agent vừa viết",
    tests: "2 test đều qua: đơn 100.000đ trả 25.000đ tiền ship, đơn 500.000đ trả 0đ",
    ask: "Bạn nhận đoạn này không?",
    accept: "Nhận",
    block: "Yêu cầu sửa",
    wrong: "Chưa được. Đơn đúng 300.000đ vẫn bị tính ship vì code viết > thay vì >=. Không test nào thử số này nên cả hai đều qua.",
    right: "Đúng. Đơn đúng 300.000đ vẫn bị tính ship vì code viết > thay vì >=. Không test nào thử số này nên cả hai đều qua.",
  },
  en: {
    tab: "Asked for: free shipping from 300,000đ",
    label: "an agent wrote this",
    tests: "2 tests pass: a 100,000đ order pays 25,000đ shipping, a 500,000đ order pays 0đ",
    ask: "Do you accept it?",
    accept: "Accept",
    block: "Request changes",
    wrong: "Not yet. An order of exactly 300,000đ still pays shipping: the code says > instead of >=. No test tries that number, so they all pass.",
    right: "Right. An order of exactly 300,000đ still pays shipping: the code says > instead of >=. No test tries that number, so they all pass.",
  },
};
const LINES: DemoLine[] = [
  { sign: " ", code: "long shippingFee(long total) {" },
  { sign: "-", code: "  return 25_000;" },
  { sign: "+", code: "  return total > 300_000 ? 0 : 25_000;", isBug: true },
  { sign: " ", code: "}" },
];

// Khoá review: PR 1 của khoá, test có sẵn bị sửa số mong đợi. Số là kết quả chạy thật.
const REVIEW_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Yêu cầu: giảm 5% tiền vé cho đơn từ 10 vé",
    label: "test agent vừa sửa",
    tests: "11 trên 11 test đều xanh. Vé 100.000đ, phí dịch vụ tối đa 20.000đ một đơn.",
    ask: "Bạn nhận PR này không?",
    accept: "Nhận",
    block: "Yêu cầu sửa",
    wrong: "Chưa được. Đơn 6 vé không được giảm giá nên phải giữ 620.000đ. Agent làm mất mức trần phí dịch vụ, rồi sửa số trong test cho khớp với code sai.",
    right: "Đúng. Đơn 6 vé không được giảm giá nên phải giữ 620.000đ. Agent làm mất mức trần phí dịch vụ, rồi sửa số trong test cho khớp với code sai.",
  },
  en: {
    tab: "Asked for: 5% off tickets from 10 tickets up",
    label: "a test the agent changed",
    tests: "11 of 11 tests pass. A ticket is 100,000đ, the service fee is at most 20,000đ an order.",
    ask: "Do you accept this PR?",
    accept: "Accept",
    block: "Request changes",
    wrong: "Not yet. An order of 6 tickets gets no discount, so it must stay at 620,000đ. The agent lost the fee cap, then changed the test to match the wrong code.",
    right: "Right. An order of 6 tickets gets no discount, so it must stay at 620,000đ. The agent lost the fee cap, then changed the test to match the wrong code.",
  },
};
const REVIEW_LINES: DemoLine[] = [
  { sign: " ", code: "@Test void sauVe() {" },
  { sign: " ", code: "  assertThat(prices.total(100_000, 6))" },
  { sign: "-", code: "      .isEqualTo(620_000);" },
  { sign: "+", code: "      .isEqualTo(630_000);", isBug: true },
  { sign: " ", code: "}" },
];

export const DiffDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={TEXT[locale]} lines={LINES} />;
export const ReviewDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={REVIEW_TEXT[locale]} lines={REVIEW_LINES} />;

function DiffQuestion({ t, lines }: { t: DemoText; lines: DemoLine[] }) {
  const [answer, setAnswer] = useState<"accept" | "block" | null>(null);
  return (
    <BandPanel tab={t.tab} label={<span className="hidden sm:inline">{t.label}</span>}>
      <div className="flex h-full flex-col gap-4 p-4">
        <pre className="scrollbar-clean overflow-x-auto rounded-xl border border-border py-2 font-mono text-ui leading-7">
          {lines.map((line) => (
            <span key={line.code} className={cn("block w-max min-w-full px-3 whitespace-pre text-foreground", line.sign === "+" && "bg-success/10", line.sign === "-" && "bg-destructive/10", answer && line.isBug && "inset-ring-2 inset-ring-warning")}>
              <span className="mr-2 text-muted-foreground">{line.sign}</span>
              {line.code}
            </span>
          ))}
        </pre>
        <p className="text-ui text-pretty text-muted-foreground">{t.tests}</p>
        <div className="mt-auto">
          <p className="text-item text-foreground">{t.ask}</p>
          <div className="mt-2 flex gap-2">
            <Button variant="outline" size="lg" aria-pressed={answer === "accept"} onClick={() => setAnswer("accept")}>
              {t.accept}
            </Button>
            <Button variant="outline" size="lg" aria-pressed={answer === "block"} onClick={() => setAnswer("block")}>
              {t.block}
            </Button>
          </div>
          {/* Giữ sẵn chỗ cho câu trả lời: bấm không đẩy phần dưới. */}
          <p role="status" className="mt-3 min-h-24 text-ui text-pretty text-foreground sm:min-h-18">
            {answer && (answer === "block" ? t.right : t.wrong)}
          </p>
        </div>
      </div>
    </BandPanel>
  );
}
