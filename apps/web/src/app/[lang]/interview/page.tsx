import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { getInterviewCatalog } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).hub.title, description: interviewStrings(lang).hub.lead } : {};
}

// Phỏng vấn, tầng 1: các chủ đề theo thứ tự lộ trình, mỗi dòng một chủ đề.
export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = interviewStrings(lang).hub;
  const topics = await getInterviewCatalog(lang);

  return (
    <PageBody className="max-w-[52rem]">
      <InterviewHeader locale={lang} active="topics" />
      <ol className="mt-2">
        {topics.map((topic, index) => (
          <li key={topic.id} className="border-b border-border">
            <Link href={localePath(lang, `/interview/${topic.id}/`)} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-4 transition-colors hover:bg-item-hover sm:px-2">
              <span className="text-[14px] text-muted-foreground tabular-nums">{String(index + 1).padStart(2, "0")}</span>
              <span className="min-w-0">
                <span className="block text-[17px] leading-7 font-semibold text-foreground group-hover:text-primary">{topic.title}</span>
                <span className="block text-[14px] text-muted-foreground tabular-nums">
                  {text.sets(topic.sets.length)}, {text.questionCount(topic.questionCount)}
                </span>
              </span>
              <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          </li>
        ))}
      </ol>
    </PageBody>
  );
}
