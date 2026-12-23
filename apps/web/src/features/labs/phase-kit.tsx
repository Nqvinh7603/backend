import { Download } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { phaseKitCommand, phaseKitUrl, phaseZipName } from "./phase-kit-files";

// Mã khởi đầu + test nghiệm thu của một chặng MiniWallet: tải zip từ chính site (server/phase-zip.ts đóng từ projects/miniwallet).

const strings = {
  vi: {
    title: "Mã khởi đầu & test nghiệm thu",
    lead: "Tải file zip, giải nén, viết phần TODO trong thư mục starter rồi chạy test nghiệm thu. Xong chặng khi lệnh dưới đây báo BUILD SUCCESS.",
    download: (id: string) => `Tải ${phaseZipName(id)}`,
    contents: "Trong zip có README, starter, acceptance (test) và solution (bản tham khảo, đọc sau khi đã tự làm). Trên Windows chạy mvnw.cmd verify trong thư mục starter.",
    short: "Mã khởi đầu & test",
    docker: "Cần JDK 25; chặng có PostgreSQL, Redis, Kafka thì cần Docker chạy sẵn (Testcontainers).",
  },
  en: {
    title: "Starter code & acceptance tests",
    lead: "Download and unzip the file, fill in the TODOs in the starter folder, then run the acceptance tests. The stage is done when the command below prints BUILD SUCCESS.",
    download: (id: string) => `Download ${phaseZipName(id)}`,
    contents: "The zip holds the README, starter, acceptance (tests) and solution (a reference to read after trying). On Windows run mvnw.cmd verify in the starter folder.",
    short: "Starter & tests",
    docker: "Needs JDK 25; stages with PostgreSQL, Redis or Kafka also need Docker running (Testcontainers).",
  },
};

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
      <p className="mt-1 text-meta text-muted-foreground">{text.contents}</p>
      <a href={phaseKitUrl(phaseId)} download className="mt-3 inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <Download className="size-4" aria-hidden />
        {text.download(phaseId)}
      </a>
    </section>
  );
}

// Một dòng link dưới tên chặng ở trang Dự án.
export function PhaseKitLink({ locale, phaseId }: { locale: Locale; phaseId: string }) {
  return (
    <a href={phaseKitUrl(phaseId)} download className="mt-1 inline-flex min-h-6 items-center gap-1 text-meta font-semibold text-primary underline-offset-4 hover:underline">
      <Download className="size-3.5" aria-hidden />
      {`${strings[locale].short}: ${phaseZipName(phaseId)}`}
    </a>
  );
}
