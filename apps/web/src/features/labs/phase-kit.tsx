import { ArrowUpRight } from "lucide-react";
import type { Locale } from "@/lib/i18n";

// Mã khởi đầu + test nghiệm thu của một chặng MiniWallet (projects/miniwallet/phase-N trong repo).
const REPO_TREE = "https://github.com/Nqvinh7603/backend/tree/main/projects/miniwallet";

const strings = {
  vi: {
    title: "Mã khởi đầu & test nghiệm thu",
    lead: "Chép thư mục starter, viết phần TODO, chạy test nghiệm thu. Xong chặng khi lệnh dưới đây báo BUILD SUCCESS.",
    folder: (id: string) => `Mở projects/miniwallet/${id} trên GitHub`,
    short: "Mã khởi đầu & test",
    docker: "Cần JDK 25; chặng có PostgreSQL, Redis, Kafka thì cần Docker chạy sẵn (Testcontainers).",
  },
  en: {
    title: "Starter code & acceptance tests",
    lead: "Copy the starter folder, fill in the TODOs, run the acceptance tests. The stage is done when the command below prints BUILD SUCCESS.",
    folder: (id: string) => `Open projects/miniwallet/${id} on GitHub`,
    short: "Starter & tests",
    docker: "Needs JDK 25; stages with PostgreSQL, Redis or Kafka also need Docker running (Testcontainers).",
  },
};

export function phaseKitUrl(phaseId: string) {
  return `${REPO_TREE}/${phaseId}`;
}

export function phaseKitCommand(phaseId: string) {
  return `cd projects/miniwallet/${phaseId}/starter && ./mvnw verify`;
}

// Khối đầy đủ ở trang một bài tập.
export function PhaseKit({ locale, phaseId }: { locale: Locale; phaseId: string }) {
  const text = strings[locale];
  return (
    <section className="mt-8 border-y border-border py-4" aria-labelledby="phase-kit">
      <h2 id="phase-kit" className="text-subhead text-foreground">
        {text.title}
      </h2>
      <p className="mt-1 text-desc text-muted-foreground">{text.lead}</p>
      <p className="prose mt-3 max-w-none">
        <code>{phaseKitCommand(phaseId)}</code>
      </p>
      <p className="mt-2 text-meta text-muted-foreground">{text.docker}</p>
      <a href={phaseKitUrl(phaseId)} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        {text.folder(phaseId)}
        <ArrowUpRight className="size-4" />
      </a>
    </section>
  );
}

// Một dòng link dưới tên chặng ở trang Dự án.
export function PhaseKitLink({ locale, phaseId }: { locale: Locale; phaseId: string }) {
  return (
    <a href={phaseKitUrl(phaseId)} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-6 items-center gap-1 text-meta font-semibold text-primary underline-offset-4 hover:underline">
      {`${strings[locale].short}: projects/miniwallet/${phaseId}`}
      <ArrowUpRight className="size-3.5" />
    </a>
  );
}
