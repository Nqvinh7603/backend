import type { Locale } from "@/lib/i18n";
import aliasEn from "./samples/alias.en.json";
import aliasVi from "./samples/alias.vi.json";
import loopEn from "./samples/loop.en.json";
import loopVi from "./samples/loop.vi.json";
import mapEn from "./samples/map.en.json";
import mapVi from "./samples/map.vi.json";
import reassignEn from "./samples/reassign.en.json";
import reassignVi from "./samples/reassign.vi.json";
import recursionEn from "./samples/recursion.en.json";
import recursionVi from "./samples/recursion.vi.json";
import swapEn from "./samples/swap.en.json";
import swapVi from "./samples/swap.vi.json";
import type { WireTrace } from "./types";

// Ví dụ có sẵn, dấu vết ghi trước bằng scripts/build-trace-samples.mjs (một lần chạy Java thật), nên khách xem từng bước
// được ngay, không tốn lượt chạy. Thứ tự: từ dễ tới khó.
export type Sample = { id: string; code: string; stdin: string; trace: WireTrace };
type Recorded = { code: string; stdin: string; trace: unknown };

const recorded: Record<Locale, [string, Recorded][]> = {
  vi: [["loop", loopVi], ["alias", aliasVi], ["reassign", reassignVi], ["recursion", recursionVi], ["swap", swapVi], ["map", mapVi]],
  en: [["loop", loopEn], ["alias", aliasEn], ["reassign", reassignEn], ["recursion", recursionEn], ["swap", swapEn], ["map", mapEn]],
};

export function samplesFor(locale: Locale): Sample[] {
  return recorded[locale].map(([id, sample]) => ({ id, code: sample.code, stdin: sample.stdin, trace: sample.trace as WireTrace }));
}
