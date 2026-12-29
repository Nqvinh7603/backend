import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { phaseKitCommand, phaseKitUrl, phaseZipName } from "./phase-kit-files";

// Mã khởi đầu + test nghiệm thu của một chặng MiniWallet: tải zip từ chính site (server/phase-zip.ts đóng từ projects/miniwallet).

const strings = {
  vi: {
    title: "Code khởi đầu và test nghiệm thu",
    lead: "Tải file zip, giải nén, viết phần TODO trong thư mục starter rồi chạy lệnh bên dưới. Lệnh báo BUILD SUCCESS là bạn đã xong cả chặng.",
    download: (id: string) => `Tải ${phaseZipName(id)}`,
    contents: "Trong zip có README, starter, acceptance (test) và solution (bản tham khảo, đọc sau khi đã tự làm). Trên Windows chạy mvnw.cmd verify trong thư mục starter.",
    short: "Code khởi đầu và test",
    docker: "Máy cần có JDK 25. Chặng dùng PostgreSQL, Redis hoặc Kafka thì cần bật Docker trước khi chạy test.",
  },
  en: {
    title: "Starter code and acceptance tests",
    lead: "Download and unzip the file, fill in the TODOs in the starter folder, then run the command below. The whole stage is done when it prints BUILD SUCCESS.",
    download: (id: string) => `Download ${phaseZipName(id)}`,
    contents: "The zip holds the README, starter, acceptance (tests) and solution (a reference to read after trying). On Windows run mvnw.cmd verify in the starter folder.",
    short: "Starter code and tests",
    docker: "You need JDK 25. Stages that use PostgreSQL, Redis or Kafka also need Docker running before you start the tests.",
  },
};

// Khối đầy đủ ở trang một bài tập. isMain: tải zip là nút chính của trang (bài có editor chạy được thì nút chính nằm ở editor).
export function PhaseKit({ locale, phaseId, isMain }: { locale: Locale; phaseId: string; isMain: boolean }) {
  const text = strings[locale];
  return (
    <section className="mt-8 border-y border-border py-4" aria-labelledby="phase-kit">
      <h2 id="phase-kit" className="text-subhead text-foreground">
        {text.title}
      </h2>
      <p className="mt-1 text-desc text-muted-foreground">{text.lead}</p>
      <Button asChild variant={isMain ? "default" : "outline"} className="mt-3">
        <a href={phaseKitUrl(phaseId)} download>
          <Download aria-hidden />
          {text.download(phaseId)}
        </a>
      </Button>
      <p className="mt-3 rounded-xl bg-muted px-3 py-2 font-mono text-desc wrap-anywhere text-foreground">{phaseKitCommand(phaseId)}</p>
      <p className="mt-3 text-desc text-muted-foreground">{text.docker}</p>
      <p className="mt-1 text-desc text-muted-foreground">{text.contents}</p>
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
