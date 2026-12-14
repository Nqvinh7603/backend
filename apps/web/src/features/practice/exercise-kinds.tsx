"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { AwsLabRows } from "@/features/aws-labs/aws-lab-rows";
import { LabRows } from "@/features/incident-labs/lab-list";
import { EXERCISE_TAB_PARAM } from "@/features/review-pr/gate";
import { ReviewRows } from "@/features/review-pr/review-rows";
import { type Locale } from "@/lib/i18n";
import { HubHero, KindCards, KindPanel, ProStrip, useHubModel, type HubData, type HubModel } from "./exercise-hub";
import { readExerciseTab, visibleExerciseTabs, type ExerciseTab, type ExerciseTabAccess } from "./exercise-tabs";
import { practiceStrings } from "./strings";

type Slots = {
  locale: Locale;
  // Tên trang + câu dẫn: nằm trong dải navy đầu trang (HubHero).
  title: string;
  lead: string;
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

// Dải đầu trang nằm ngoài Suspense của tab: đổi tab (hay Suspense đổi bản chờ → bản thật) không dựng lại tên trang.
export function ExerciseKinds(props: Slots) {
  const access = useTabAccess();
  const model = useHubModel(props.locale, props.hub, access);
  const hero = <HubHero locale={props.locale} model={model} title={props.title} lead={props.lead} />;
  if (!visibleExerciseTabs(access))
    return (
      <>
        {hero}
        <ExerciseKindsView {...props} model={model} tab={null} />
      </>
    );
  return (
    <>
      {hero}
      <Suspense fallback={<ExerciseKindsView {...props} model={model} tab="code" />}>
        <TabFromUrl {...props} model={model} access={access} />
      </Suspense>
    </>
  );
}

function TabFromUrl({ access, ...props }: Slots & { model: HubModel; access: ExerciseTabAccess }) {
  const params = useSearchParams();
  return <ExerciseKindsView {...props} tab={readExerciseTab(params.get(EXERCISE_TAB_PARAM), access)} />;
}

// Danh sách: một cột đọc được (tối đa 68rem), neo trái như các trang làm việc khác.
const COLUMN = "max-w-[68rem] min-w-0";

// Bấm thẻ mà đầu danh sách còn nằm dưới mép màn hình: cuộn tới danh sách (mượt, tức thì khi giảm chuyển động). Danh sách đã
// thấy được thì không cuộn: đầu trang đứng yên (e2e exercise-tabs).
function revealList(el: HTMLElement | null) {
  if (!el || el.getBoundingClientRect().top < window.innerHeight - 48) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

export function ExerciseKindsView({ locale, model, code, project, grading, tab }: Slots & { model: HubModel; tab: ExerciseTab | null }) {
  const text = practiceStrings(locale);
  const listRef = useRef<HTMLDivElement>(null);
  const wantsReveal = useRef(false);
  useEffect(() => {
    if (!wantsReveal.current) return;
    wantsReveal.current = false;
    revealList(listRef.current);
  }, [tab]);
  const pick = (next: ExerciseTab) => {
    if (next === tab) revealList(listRef.current);
    else wantsReveal.current = true;
  };
  const showCode = tab === null || tab === "code";
  const showProject = tab === null || tab === "project";
  const active = tab ? model.cards.find((card) => card.key === tab) : undefined;
  const gap = tab ? "mt-6" : "";
  return (
    <>
      <KindCards locale={locale} model={model} tab={tab} onPick={pick} />
      <ProStrip locale={locale} model={model} />
      <div ref={listRef} className="mt-10 scroll-mt-20">
        {active && <KindPanel locale={locale} card={active} viewer={model.viewer} phases={model.phases} />}
        {/* #practice là neo cũ (trang một bài quay về "/project/#practice"): giữ trên khối danh sách. */}
        {showCode && (
          <section id="practice" className={`${gap} scroll-mt-20 ${COLUMN}`} aria-labelledby="practice-title">
            <h2 id="practice-title" className="text-subhead text-foreground">
              {text.sectionTitle}
            </h2>
            <div className="mt-4">{code}</div>
          </section>
        )}
        {tab === "review-pr" && (
          <section className={`${gap} ${COLUMN}`} aria-label={text.tabs["review-pr"]}>
            <ReviewRows locale={locale} />
          </section>
        )}
        {tab === "incident-labs" && (
          <section className={`${gap} ${COLUMN}`} aria-label={text.tabs["incident-labs"]}>
            <LabRows locale={locale} />
          </section>
        )}
        {tab === "aws-labs" && (
          <section className={`${gap} ${COLUMN}`} aria-label={text.tabs["aws-labs"]}>
            <AwsLabRows locale={locale} />
          </section>
        )}
        {showProject && <div className={`${COLUMN} ${tab ? "[&>section:first-child]:mt-6" : ""}`}>{project}</div>}
        {(showCode || showProject) && <div className={COLUMN}>{grading}</div>}
      </div>
    </>
  );
}
