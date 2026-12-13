"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { LinkTabs } from "@/components/link-tabs";
import { useCurrentUser } from "@/features/auth/current-user";
import { AwsLabRows } from "@/features/aws-labs/aws-lab-rows";
import { awsStrings } from "@/features/aws-labs/strings";
import { LabRows } from "@/features/incident-labs/lab-list";
import { incidentStrings } from "@/features/incident-labs/strings";
import { EXERCISE_TAB_PARAM } from "@/features/review-pr/gate";
import { ReviewRows } from "@/features/review-pr/review-rows";
import { reviewStrings } from "@/features/review-pr/strings";
import { type Locale } from "@/lib/i18n";
import { exerciseTabHref, readExerciseTab, visibleExerciseTabs, type ExerciseTab, type ExerciseTabAccess } from "./exercise-tabs";
import { practiceStrings } from "./strings";

type Slots = {
  locale: Locale;
  // Tên trang + câu dẫn; link neo "Dự án MiniWallet ↓" chỉ có khi không có tab.
  header: ReactNode;
  projectLink: ReactNode;
  // Luyện code (Java | SQL), cột phải (tiến độ, cách chấm), các chặng MiniWallet: dựng sẵn trên server.
  code: ReactNode;
  rail: ReactNode;
  project: ReactNode;
};

// Các ô con nằm thẳng trong lưới của /project/ (cột trái nội dung, cột phải dính từ 64rem). Người không mở được Review PR
// hay Sự cố production (khách, thành viên chưa có cờ, quản trị đang "xem với vai trò") luôn thấy trang như cũ: HTML tĩnh
// cũng là bản này. Người qua ít nhất một cổng: hàng tab LinkTabs dưới tên trang, mỗi tab một URL (exercise-tabs.ts),
// chỉ tab mình mở được.
export function ExerciseKinds(props: Slots) {
  const { user } = useCurrentUser();
  const access = { reviewPr: user?.features?.reviewPr === true, incidentLabs: user?.features?.incidentLabs === true, awsLabs: user?.features?.awsLabs === true };
  if (!visibleExerciseTabs(access)) return <ExerciseKindsView {...props} access={access} tab={null} />;
  return (
    <Suspense fallback={<ExerciseKindsView {...props} access={access} tab="code" />}>
      <TabFromUrl {...props} access={access} />
    </Suspense>
  );
}

function TabFromUrl(props: Slots & { access: ExerciseTabAccess }) {
  const params = useSearchParams();
  return <ExerciseKindsView {...props} tab={readExerciseTab(params.get(EXERCISE_TAB_PARAM), props.access)} />;
}

const COLUMN = "max-w-[60rem] min-w-0 @min-[64rem]:col-start-1 @min-[64rem]:max-w-none";

export function ExerciseKindsView({ locale, header, projectLink, code, rail, project, access, tab }: Slots & { access: ExerciseTabAccess; tab: ExerciseTab | null }) {
  const text = practiceStrings(locale);
  const tabs = visibleExerciseTabs(access) ?? [];
  const showCode = tab === null || tab === "code";
  const showProject = tab === null || tab === "project";
  return (
    <>
      {/* self-start: tên trang và hàng tab không bao giờ giãn theo hàng lưới (gạch chân tab nằm ở đáy khung nav). */}
      <div className="flex max-w-[60rem] flex-wrap items-end justify-between gap-x-6 gap-y-2 self-start @min-[64rem]:col-start-1 @min-[64rem]:max-w-none" data-exercise-header="">
        {header}
        {tab === null && projectLink}
      </div>
      {tab && <LinkTabs label={text.tabs.label} scroll={false} className={`mt-6 self-start ${COLUMN}`} tabs={tabs.map((key) => ({ href: exerciseTabHref(locale, key), label: text.tabs[key], isActive: key === tab }))} />}
      {/* #practice là neo cũ (trang một bài quay về "/project/#practice"): giữ trên khối danh sách. */}
      {showCode && (
        <section id="practice" className={`mt-6 scroll-mt-20 ${COLUMN}`} aria-labelledby="practice-title">
          <h2 id="practice-title" className="sr-only">
            {text.sectionTitle}
          </h2>
          {code}
        </section>
      )}
      {tab === "review-pr" && (
        <section className={`mt-4 ${COLUMN}`} aria-label={text.tabs["review-pr"]}>
          <p className="max-w-prose text-desc text-muted-foreground">{reviewStrings(locale).lead}</p>
          <ReviewRows locale={locale} />
        </section>
      )}
      {tab === "incident-labs" && (
        <section className={`mt-4 ${COLUMN}`} aria-label={text.tabs["incident-labs"]}>
          <p className="max-w-prose text-desc text-muted-foreground">{incidentStrings(locale).lead}</p>
          <LabRows locale={locale} />
        </section>
      )}
      {tab === "aws-labs" && (
        <section className={`mt-4 ${COLUMN}`} aria-label={text.tabs["aws-labs"]}>
          <p className="max-w-prose text-desc text-muted-foreground">{awsStrings(locale).lead}</p>
          <AwsLabRows locale={locale} />
        </section>
      )}
      {rail}
      {showProject && <div className={`${COLUMN} ${tab ? "[&>section:first-child]:mt-6" : ""}`}>{project}</div>}
    </>
  );
}
