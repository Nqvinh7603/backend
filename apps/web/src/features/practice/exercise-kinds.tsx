"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { AwsLabRows } from "@/features/aws-labs/aws-lab-rows";
import { awsStrings } from "@/features/aws-labs/strings";
import { LabRows } from "@/features/incident-labs/lab-list";
import { incidentStrings } from "@/features/incident-labs/strings";
import { EXERCISE_TAB_PARAM } from "@/features/review-pr/gate";
import { ReviewRows } from "@/features/review-pr/review-rows";
import { reviewStrings } from "@/features/review-pr/strings";
import { type Locale } from "@/lib/i18n";
import { HubHero, KindCards, useHubModel, type HubData } from "./exercise-hub";
import { readExerciseTab, visibleExerciseTabs, type ExerciseTab, type ExerciseTabAccess } from "./exercise-tabs";
import { practiceStrings } from "./strings";

type Slots = {
  locale: Locale;
  // Tên trang + câu dẫn.
  header: ReactNode;
  // Dữ liệu của khối "bài tiếp theo" và thẻ loại bài (dựng sẵn trên server: bài Java / SQL, chặng MiniWallet, code mẫu).
  hub: HubData;
  // Luyện code (Java | SQL), các chặng MiniWallet, cách chấm bài: dựng sẵn trên server.
  code: ReactNode;
  project: ReactNode;
  grading: ReactNode;
};

// Bài tập (/project/): tên trang, khối "bài tiếp theo", một thẻ cho mỗi loại bài, rồi danh sách. Người qua ít nhất một
// cổng (Review PR, Sự cố production, AWS lab) thì thẻ là tab, mỗi tab một URL (exercise-tabs.ts), chỉ thẻ mình mở được.
// Không qua cổng nào (khách, thành viên chưa có cờ, quản trị đang "xem với vai trò"): thẻ Viết code + Dự án dẫn tới mục
// trên cùng trang, danh sách như cũ (Luyện code rồi MiniWallet). HTML tĩnh cũng là bản này.
// Quyền mở tab lần trước (máy này): trong lúc chờ /api/me dùng bản nhớ để thẻ Review PR / Sự cố / AWS lab có sẵn chỗ ngay
// từ khung hình đầu. Trước đây trang vẽ 2 thẻ rồi /api/me về mới chèn thêm, cả trang nhảy ~300px (Safari thấy rõ, 13/12).
const ACCESS_KEY = "sr_exercise_access";
const NO_ACCESS: ExerciseTabAccess = { reviewPr: false, incidentLabs: false, awsLabs: false };

// Chuỗi JSON lưu lần trước ("" = chưa có). Server và lúc hydrate: "" (HTML tĩnh là bản không cổng); ngay sau hydrate
// React đọc lại bản client và vẽ lại đồng bộ, trước khi trình duyệt vẽ.
const noop = () => () => {};
function readRemembered() {
  try {
    return localStorage.getItem(ACCESS_KEY) ?? "";
  } catch {
    return "";
  }
}

function useTabAccess(): ExerciseTabAccess {
  const { user, isLoading } = useCurrentUser();
  const rememberedRaw = useSyncExternalStore(noop, readRemembered, () => "");
  let remembered: ExerciseTabAccess | null = null;
  try {
    remembered = rememberedRaw ? { ...NO_ACCESS, ...(JSON.parse(rememberedRaw) as Partial<ExerciseTabAccess>) } : null;
  } catch {
    remembered = null;
  }
  const live: ExerciseTabAccess | null = user ? { reviewPr: user.features?.reviewPr === true, incidentLabs: user.features?.incidentLabs === true, awsLabs: user.features?.awsLabs === true } : null;
  const liveKey = live ? JSON.stringify(live) : "";
  useEffect(() => {
    if (isLoading) return;
    try {
      if (liveKey) localStorage.setItem(ACCESS_KEY, liveKey);
      else localStorage.removeItem(ACCESS_KEY);
    } catch {
      // Không lưu được thì lần sau chờ /api/me.
    }
  }, [isLoading, liveKey]);
  if (isLoading) return remembered ?? NO_ACCESS;
  return live ?? NO_ACCESS;
}

export function ExerciseKinds(props: Slots) {
  const access = useTabAccess();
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

// Danh sách: một cột đọc được (tối đa 68rem), neo trái như các trang làm việc khác.
const COLUMN = "max-w-[68rem] min-w-0";

export function ExerciseKindsView({ locale, header, hub, code, project, grading, access, tab }: Slots & { access: ExerciseTabAccess; tab: ExerciseTab | null }) {
  const text = practiceStrings(locale);
  const model = useHubModel(locale, hub, access);
  const showCode = tab === null || tab === "code";
  const showProject = tab === null || tab === "project";
  return (
    <>
      {header}
      <HubHero locale={locale} model={model} />
      <KindCards locale={locale} model={model} tab={tab} />
      {/* #practice là neo cũ (trang một bài quay về "/project/#practice"): giữ trên khối danh sách. */}
      {showCode && (
        <section id="practice" className={`mt-10 scroll-mt-20 ${COLUMN}`} aria-labelledby="practice-title">
          <h2 id="practice-title" className="text-subhead text-foreground">
            {text.sectionTitle}
          </h2>
          <div className="mt-4">{code}</div>
        </section>
      )}
      {tab === "review-pr" && (
        <section className={`mt-10 ${COLUMN}`} aria-label={text.tabs["review-pr"]}>
          <p className="max-w-prose text-desc text-muted-foreground">{reviewStrings(locale).lead}</p>
          <ReviewRows locale={locale} />
        </section>
      )}
      {tab === "incident-labs" && (
        <section className={`mt-10 ${COLUMN}`} aria-label={text.tabs["incident-labs"]}>
          <p className="max-w-prose text-desc text-muted-foreground">{incidentStrings(locale).lead}</p>
          <LabRows locale={locale} />
        </section>
      )}
      {tab === "aws-labs" && (
        <section className={`mt-10 ${COLUMN}`} aria-label={text.tabs["aws-labs"]}>
          <p className="max-w-prose text-desc text-muted-foreground">{awsStrings(locale).lead}</p>
          <AwsLabRows locale={locale} />
        </section>
      )}
      {showProject && <div className={`${COLUMN} ${tab ? "[&>section:first-child]:mt-10" : ""}`}>{project}</div>}
      {(showCode || showProject) && <div className={COLUMN}>{grading}</div>}
    </>
  );
}
