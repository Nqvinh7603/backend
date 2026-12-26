"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { GARDEN_PATH } from "./gate";
import { fedTotal, foodLeft, isPetId, levelOf, plotOf, type PetId, type Stage } from "./garden";
import { PetEngine } from "./run/engine";
import { onPetCommand, setPetHidden } from "./store";
import { PET_LINES, petStrings } from "./strings";
import "./pet.css";

const MENU_MS = 6000;

export default function PetLayer({ locale, pathname }: { locale: Locale; pathname: string }) {
  const progress = useProgress();
  const now = useNow();
  const { garden } = progress;
  const id = garden?.pick?.id;
  if (!isPetId(id)) return null;
  const { stage, have, need } = levelOf(fedTotal(garden, id));
  const isHungry = foodLeft(garden) === 0 && plotOf(progress.cards, now, 0).ripe > 0;
  return <RunningPet key={id} id={id} stage={stage} warmth={stage === "newborn" ? have / need : 1} isHungry={isHungry} locale={locale} pathname={pathname} />;
}

type Props = { id: PetId; stage: Stage; warmth: number; isHungry: boolean; locale: Locale; pathname: string };

function RunningPet({ id, stage, warmth, isHungry, locale, pathname }: Props) {
  const t = petStrings(locale);
  const layerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<PetEngine | null>(null);
  const firstStage = useRef(stage);
  const [isMenuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!layerRef.current) return;
    const engine = new PetEngine({ layer: layerRef.current, menu: menuRef.current, id, stage: firstStage.current, lines: PET_LINES[locale], onTap: () => setMenuOpen((open) => !open) });
    engineRef.current = engine;
    const stop = onPetCommand((command) => (command === "feed" ? engine.feed() : engine.perform()));
    return () => {
      stop();
      engine.destroy();
      engineRef.current = null;
    };
  }, [id, locale]);

  useEffect(() => {
    engineRef.current?.setWarmth(warmth);
    engineRef.current?.setStage(stage);
  }, [stage, warmth, locale]);

  useEffect(() => {
    if (engineRef.current) engineRef.current.isHungry = isHungry;
  }, [isHungry, locale]);

  useEffect(() => engineRef.current?.refresh(), [pathname]);

  // Bảng nhỏ: tự đóng sau vài giây, khi bấm ra ngoài hay Esc.
  useEffect(() => {
    if (engineRef.current) engineRef.current.isHeld = isMenuOpen;
    if (!isMenuOpen) return;
    const events = new AbortController();
    const close = () => setMenuOpen(false);
    const timer = window.setTimeout(close, MENU_MS);
    window.addEventListener("pointerdown", (event) => !layerRef.current?.parentElement?.contains(event.target as Node) && close(), { signal: events.signal });
    window.addEventListener("keydown", (event) => event.key === "Escape" && close(), { signal: events.signal });
    return () => {
      window.clearTimeout(timer);
      events.abort();
    };
  }, [isMenuOpen]);

  return (
    <div className="pet-layer print:hidden" data-menu={isMenuOpen || undefined}>
      <div ref={layerRef} aria-hidden="true" />
      <div ref={menuRef} className="pet-menu" role="group" aria-label={t.menuLabel} hidden={!isMenuOpen}>
        <Link href={localePath(locale, GARDEN_PATH)} prefetch={false} onClick={() => setMenuOpen(false)}>
          {t.openGarden}
        </Link>
        <button type="button" onClick={() => setPetHidden(true)}>
          {t.hide}
        </button>
      </div>
    </div>
  );
}
