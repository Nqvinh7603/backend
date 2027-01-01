"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Garden, Store } from "@/features/progress/schema";
import { feedPet, openGarden, pickPet } from "@/features/progress/store";
import { useNow, useProgress, useProgressSettled } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { PET_ART, petSvg } from "./art";
import { fruitSvg, plantSvg } from "./art/crops";
import { CROP_KINDS, fedTotal, foodLeft, isPetId, levelOf, MAX_PLANTS, plotOf, RARE, skyOf, ZODIAC, zodiacOf, type PetId, type Plot } from "./garden";
import { GardenScene } from "./garden-scene";
import { sendPet, setPetHidden, usePetHidden } from "./store";
import { newbornCopy, petStrings, SIGN, SPECIES } from "./strings";
import "./pet.css";

// id thẻ → [tên câu hỏi, số thứ tự loại cây trong CROP_KINDS] (app/[lang]/me/garden/plants).
export type PlantIndex = Record<string, [string, number]>;

// SVG tĩnh của mình (features/pet/art), không có dữ liệu người dùng.
const Drawing = ({ svg, className }: { svg: string; className?: string }) => <span aria-hidden="true" className={cn("block", className)} dangerouslySetInnerHTML={{ __html: svg }} />;

// Vườn linh thú: khung vườn (thẻ đang ôn là cây), thẻ của con đang nuôi, rồi danh sách để chọn. Vườn chỉ được tạo trong tiến độ
// khi chủ tài khoản mở trang này lần đầu.
export function GardenScreen({ locale }: { locale: Locale }) {
  const { user } = useCurrentUser();
  const progress = useProgress();
  const isSettled = useProgressSettled();
  const now = useNow();
  const isReady = isSettled && user?.features?.petGarden === true;
  const hasGarden = progress.garden !== undefined;
  useEffect(() => {
    if (isReady && !hasGarden) openGarden();
  }, [isReady, hasGarden]);

  return (
    <div className="mt-8">
      <Plots locale={locale} plot={isReady ? plotOf(progress.cards, now) : null} hour={now ? new Date(now).getHours() : 12} />
      <PetCard locale={locale} garden={isReady ? progress.garden : undefined} />
      <Picker locale={locale} garden={isReady ? progress.garden : undefined} isReady={isReady} />
    </div>
  );
}

function usePlantIndex(locale: Locale, isNeeded: boolean) {
  const [index, setIndex] = useState<PlantIndex | null>(null);
  useEffect(() => {
    if (!isNeeded) return;
    let isCancelled = false;
    fetch(localePath(locale, "/me/garden/plants/"))
      .then((response) => (response.ok ? (response.json() as Promise<PlantIndex>) : {}))
      .catch(() => ({}))
      .then((next) => !isCancelled && setIndex(next));
    return () => {
      isCancelled = true;
    };
  }, [locale, isNeeded]);
  return index;
}

function Plots({ locale, plot, hour }: { locale: Locale; plot: Plot | null; hour: number }) {
  const t = petStrings(locale);
  const index = usePlantIndex(locale, Boolean(plot?.shown.length));
  const plants = index && plot ? plot.shown : [];
  const review = localePath(locale, "/interview/review/");
  const status = !plot ? null : plot.ripe > 0 ? t.plot(plot.ripe, plot.growing) : plot.growing > 0 ? t.noneRipe(plot.growing, plot.nextInDays ?? 1) : t.noPlants;
  return (
    <section aria-label={t.garden}>
      <div className="pet-garden" data-garden data-sky={skyOf(hour)}>
        <GardenScene />
        <div className="pet-soil" data-ground />
        <ul className="pet-plots">
          {Array.from({ length: MAX_PLANTS }, (_, slot) => {
            const plant = plants[slot];
            if (!plant) {
              return (
                <li key={slot} aria-hidden="true" className="pet-plot" data-plot>
                  <Drawing svg={plantSvg()} className="flex w-full justify-center" />
                </li>
              );
            }
            const [title, crop] = index?.[plant.id] ?? [t.garden, CROP_KINDS.length - 1];
            const state = plant.growth === 2 ? t.ripe : t.inDays(plant.inDays);
            const drawing = (
              <>
                <span className="pet-tag">{state}</span>
                <Drawing svg={plantSvg(CROP_KINDS[crop], plant.growth)} className="flex w-full justify-center" />
              </>
            );
            return (
              <li key={plant.id} title={title}>
                {plant.growth === 2 ? (
                  <Link href={review} prefetch={false} className="pet-plot" data-plot data-ripe aria-label={t.plantLabel(title, state)}>
                    {drawing}
                  </Link>
                ) : (
                  <div className="pet-plot" data-plot>
                    <span className="sr-only">{title}</span>
                    {drawing}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-4 flex min-h-18 flex-wrap items-center justify-between gap-3 sm:min-h-10">
        {status ? <p className="text-lead text-foreground">{status}</p> : <Skeleton className="h-6 w-64" />}
        {plot && (
          <Button asChild variant={plot.ripe > 0 ? "default" : "outline"}>
            <Link href={plot.ripe > 0 ? review : localePath(locale, "/interview/")} prefetch={false}>
              {plot.ripe > 0 ? t.harvest : t.learn}
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}

const CARD = "mt-8 grid min-h-[25rem] content-center gap-6 rounded-2xl border border-border bg-card p-6 sm:min-h-64 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center";

function PetCard({ locale, garden }: { locale: Locale; garden: Store["garden"] }) {
  const t = petStrings(locale);
  const isHidden = usePetHidden();
  const id = garden?.pick?.id;
  if (!garden) {
    return (
      <div className={CARD} aria-busy="true">
        <Skeleton className="mx-auto size-40 rounded-2xl" />
        <div className="space-y-3">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
      </div>
    );
  }
  if (!isPetId(id)) {
    return (
      <section className={CARD}>
        <Drawing svg={petSvg("rong", "newborn", "card")} className="pet-alive mx-auto w-44" />
        <div>
          <h2 className="text-subhead text-foreground">{t.pickFirst}</h2>
          <p className="mt-1 text-desc text-muted-foreground">{t.pickFirstBody(foodLeft(garden))}</p>
        </div>
      </section>
    );
  }
  const { name, area, skill } = SPECIES[locale][id];
  const { level, stage, have, need } = levelOf(fedTotal(garden, id));
  const food = foodLeft(garden);
  const newborn = stage === "newborn" ? newbornCopy(locale, id, need - have) : null;
  function feed() {
    if (feedPet(id as PetId)) sendPet("feed");
  }
  return (
    <section className={CARD}>
      <Drawing svg={petSvg(id, stage, "card")} className="pet-alive mx-auto w-44 sm:w-full" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-heading text-foreground">{newborn?.title ?? t[stage](name)}</h2>
          <p className="text-ui font-semibold text-foreground tabular-nums">{t.level(level)}</p>
        </div>
        <p className="text-desc text-muted-foreground">{t.area(area)}</p>
        <Progress value={(have / need) * 100} className="mt-4 h-2" aria-label={t.level(level)} />
        <p className="mt-2 text-desc text-muted-foreground tabular-nums">{newborn?.next ?? t.next(need - have, level + 1)}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={feed} disabled={food === 0}>
            {t.feed}
          </Button>
          {stage !== "newborn" && !isHidden && (
            <Button variant="outline" onClick={() => sendPet("perform")}>
              {t.perform(skill)}
            </Button>
          )}
          <p className="flex items-center gap-1.5 text-ui text-foreground tabular-nums" aria-live="polite">
            <Drawing svg={fruitSvg(PET_ART[id].crop)} className="w-6" />
            {food > 0 ? t.food(food) : t.noFood}
          </p>
        </div>
        <Label className="mt-4 flex min-h-10 w-fit cursor-pointer items-center gap-3 text-ui font-normal text-foreground">
          <Switch checked={!isHidden} onCheckedChange={(isOn) => setPetHidden(!isOn)} />
          {t.roam}
        </Label>
        <p className="text-desc text-muted-foreground">{t.calm}</p>
      </div>
    </section>
  );
}

function Picker({ locale, garden, isReady }: { locale: Locale; garden: Garden | undefined; isReady: boolean }) {
  const t = petStrings(locale);
  const [year, setYear] = useState("");
  const [answer, setAnswer] = useState("");
  const picked = garden?.pick?.id;

  // Năm sinh chỉ dùng tại chỗ để tra con giáp, không gửi và không lưu.
  function findZodiac(event: FormEvent) {
    event.preventDefault();
    const value = Number(year);
    const id = zodiacOf(value, new Date().getFullYear());
    if (!id) return setAnswer(t.badYear);
    pickPet(id);
    setAnswer(t.zodiacOf(value, SIGN[id] ?? "", SPECIES[locale][id].name));
  }

  const tiles = (ids: readonly PetId[]) => (
    <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {ids.map((id) => {
        const { name, area } = SPECIES[locale][id];
        const fed = fedTotal(garden, id);
        const sign = SIGN[id];
        return (
          <li key={id}>
            <button
              type="button"
              disabled={!isReady}
              aria-pressed={picked === id}
              onClick={() => pickPet(id)}
              className="flex h-full w-full cursor-pointer flex-col items-center rounded-xl border border-border bg-card px-2 pt-3 pb-4 text-center transition-colors hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
            >
              <Drawing svg={petSvg(id, "adult", `pick-${id}`)} className="pet-alive w-full max-w-32" />
              <span className="mt-1 text-item text-foreground">{sign ? `${sign}, ${name.toLowerCase()}` : name}</span>
              <span className="text-desc text-muted-foreground">{area}</span>
              {fed > 0 && <span className="text-desc text-muted-foreground tabular-nums">{t.level(levelOf(fed).level)}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <section className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-subhead text-foreground">{t.zodiac}</h2>
            <p className="max-w-xl text-desc text-muted-foreground">{t.zodiacBody}</p>
          </div>
          <form onSubmit={findZodiac} className="flex items-center gap-2">
            <Label htmlFor="birth-year" className="text-ui font-normal whitespace-nowrap">
              {t.birthYear}
            </Label>
            <Input id="birth-year" value={year} onChange={(event) => setYear(event.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={4} placeholder="2000" autoComplete="off" className="w-20" />
            <Button type="submit" variant="outline" disabled={!isReady}>
              {t.findZodiac}
            </Button>
          </form>
        </div>
        <p role="status" className="mt-2 min-h-11 text-desc text-foreground sm:min-h-6">
          {answer}
        </p>
        {tiles(ZODIAC)}
      </section>
      <section className="mt-10">
        <h2 className="text-subhead text-foreground">{t.rare}</h2>
        <p className="text-desc text-muted-foreground">{t.rareBody}</p>
        {tiles(RARE)}
      </section>
    </>
  );
}
