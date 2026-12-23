import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { IdeTokens } from "@/features/ide/ide-tokens";
import { isLocale } from "@/lib/i18n";

// Cả hai plugin đã công khai: VS Code từ 02/12/2026, IntelliJ được JetBrains duyệt 03/12/2026.
const VSCODE_URL = "https://marketplace.visualstudio.com/items?itemName=steelreed.steelreed";
const JETBRAINS_URL = "https://plugins.jetbrains.com/plugin/36668-steelreed-java-interview-practice";

const TEXT = {
  vi: {
    title: "Làm bài trong IntelliJ / VS Code",
    lead: "Cài plugin SteelReed, dán token tạo ở dưới, rồi mở đề, chạy thử và nộp bài ngay trong IDE quen thuộc. Token chỉ dùng cho phần bài tập code, hết hạn sau 90 ngày và thu hồi được bất cứ lúc nào.",
    vscode: "Plugin VS Code →",
    jetbrains: "Plugin IntelliJ →",
    steps: ["Cài plugin: tìm \"SteelReed\" trong Extensions (VS Code) hoặc Settings → Plugins → Marketplace (IntelliJ).", "Tạo token ở dưới và chép lại.", "Trong IDE chọn SteelReed: Sign in, dán token."],
  },
  en: {
    title: "Practise in IntelliJ / VS Code",
    lead: "Install the SteelReed plugin, paste a token created below, then open, run and submit exercises right in your IDE. A token only works for the code exercises, expires after 90 days and can be revoked at any time.",
    vscode: "VS Code plugin →",
    jetbrains: "IntelliJ plugin →",
    steps: ["Install the plugin: search \"SteelReed\" in Extensions (VS Code) or Settings → Plugins → Marketplace (IntelliJ).", "Create a token below and copy it.", "In the IDE choose SteelReed: Sign in and paste the token."],
  },
};

export async function generateMetadata({ params }: PageProps<"/[lang]/me/ide">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: TEXT[lang].title, robots: { index: false, follow: false } } : {};
}

// Dưới /me nên đã cần đăng nhập (proxy.ts). Quản lý token cho plugin IDE.
export default async function IdePage({ params }: PageProps<"/[lang]/me/ide">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = TEXT[lang];
  return (
    <PageBody className="max-w-[48rem]">
      <PageHeader title={text.title} lead={text.lead} />
      <ol className="mt-6 mb-8 grid gap-2 text-ui text-foreground">
        {text.steps.map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="font-semibold text-primary tabular-nums">{index + 1}.</span>
            {step}
          </li>
        ))}
      </ol>
      <p className="-mt-4 mb-8 flex flex-wrap gap-x-6 gap-y-2 text-ui">
        <a href={VSCODE_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline">
          {text.vscode}
        </a>
        <a href={JETBRAINS_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline">
          {text.jetbrains}
        </a>
      </p>
      <IdeTokens locale={lang} />
    </PageBody>
  );
}
