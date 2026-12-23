import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { archCategories } from "@shared/data/architecture";
import { StageBody, StagePage } from "@/components/page-stage";
import { FlowCard, ThumbLogoSprite } from "@/features/simulations/flow-card";
import { SimulationsHero } from "@/features/simulations/hero";
import { SimulationBrowser } from "@/features/simulations/index-client";
import { flowGroups, orderedFlows } from "@/features/simulations/layout";
import { LegacyHashRedirect } from "@/features/simulations/legacy-hash-redirect";
import { simulationStrings } from "@/features/simulations/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/architecture">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = simulationStrings(lang);
  return { title: text.title, description: text.body };
}

// Mô phỏng (đổi 05/12/2026, chủ dự án: danh sách chữ "nhàm"): đầu trang có sơ đồ thật đang chạy và ba con số, thanh lọc
// một hàng (chủ đề, cấp độ), rồi các nhóm theo chủ đề, mỗi luồng một thẻ có ảnh thu nhỏ của chính sơ đồ luồng đó.
// Khách cũng xem trang này: thẻ và đầu trang không có chữ của bước nào (chỉ khối, mũi tên, tên, một dòng "dạy gì").
export default async function ArchitecturePage({ params }: PageProps<"/[lang]/architecture">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const groups = flowGroups();
  const cards = Object.fromEntries(orderedFlows.map((flow) => [flow.id, <FlowCard key={flow.id} flow={flow} locale={lang} />]));

  return (
    <StagePage>
      <ThumbLogoSprite flows={orderedFlows} />
      <SimulationsHero locale={lang} flows={orderedFlows} />
      <StageBody className="pt-0!">
        <SimulationBrowser
          locale={lang}
          groups={groups.map((group) => ({ category: group.category, label: archCategories[group.category][lang], flows: group.flows.map((flow) => ({ id: flow.id, level: flow.level })) }))}
          cards={cards}
        />
      </StageBody>
      <LegacyHashRedirect locale={lang} ids={orderedFlows.map((flow) => flow.id)} />
    </StagePage>
  );
}
