"use client";

import { ArrowLeftRight, X } from "lucide-react";
import type { CSSProperties } from "react";
import type { Locale } from "@/lib/i18n";
import type { JdReading } from "./read-jd";
import type { Schedule, Wanted } from "./schedule";
import { SkillLogo } from "./skill-logo";
import { SKILLS, skillById, SOFT_SKILLS, type Skill } from "./skills";
import type { JdStrings } from "./strings";
import "@/features/notebook/book-colors.css";

const tint = (color: string) => ({ "--tech": color }) as CSSProperties;

// JD gọi đích danh sản phẩm ("Oracle") thì ô mang đúng tên và logo đó, không phải tên chung.
function faceOf(skill: Skill, reading: JdReading | null, locale: Locale) {
  const found = reading?.skills.find((item) => item.id === skill.id);
  const faces = (skill.faces ?? []).filter((face) => found?.faces.includes(face.name));
  const main = faces.find((face) => face.logo) ?? faces[0];
  return {
    name: faces.length > 0 ? faces.map((face) => face.name).join(", ") : skill.name[locale],
    // Có tên sản phẩm mà không có logo của nó (Oracle): hình nét, không mượn logo của hãng khác.
    logo: main ? main.logo : skill.logo,
    color: main?.color ?? skill.color,
    words: found?.words ?? [],
  };
}

type TilesProps = { locale: Locale; t: JdStrings; wanted: readonly Wanted[]; schedule: Schedule | null; reading: JdReading | null; onChange: (wanted: Wanted[]) => void };

export function SkillTiles({ locale, t, wanted, schedule, reading, onChange }: TilesProps) {
  const order = [...wanted].sort((a, b) => Number(a.strength === "plus") - Number(b.strength === "plus") || SKILLS.findIndex((skill) => skill.id === a.id) - SKILLS.findIndex((skill) => skill.id === b.id));
  return (
    <ul className="jd-skills">
      {order.map(({ id, strength }) => {
        const skill = skillById(id);
        if (!skill) return null;
        const face = faceOf(skill, reading, locale);
        const count = schedule?.loads.find((load) => load.id === id)?.count;
        const isMust = strength === "must";
        return (
          <li key={id} className="jd-skill" data-nb-book="jd" style={tint(face.color)}>
            <div className="flex items-start justify-between gap-2">
              <SkillLogo logo={face.logo} icon={skill.icon} />
              <button type="button" className="jd-remove" aria-label={t.remove(face.name)} onClick={() => onChange(wanted.filter((item) => item.id !== id))}>
                <X aria-hidden="true" />
              </button>
            </div>
            <h3 className="jd-skill-name">{face.name}</h3>
            {face.words.length > 0 && <p className="jd-said">{t.said(face.words.slice(0, 4).join(", "))}</p>}
            <div className="jd-skill-foot">
              <span className="jd-skill-count">{count === undefined ? " " : t.questions(count)}</span>
              <button type="button" className="jd-strength" data-strength={strength} aria-label={isMust ? t.toPlus(face.name) : t.toMust(face.name)} onClick={() => onChange(wanted.map((item) => (item.id === id ? { ...item, strength: isMust ? "plus" : "must" } : item)))}>
                {isMust ? t.must : t.plus}
                <ArrowLeftRight aria-hidden="true" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Lưới chọn tay: lúc chưa có JD, và "Thêm kỹ năng khác" khi đã có lịch.
export function SkillPicker({ locale, t, counts, wanted, onPick }: { locale: Locale; t: JdStrings; counts: Record<string, number>; wanted: readonly Wanted[]; onPick: (id: string) => void }) {
  const chosen = new Set(wanted.map((skill) => skill.id));
  return (
    <ul className="jd-picker">
      {SKILLS.filter((skill) => skill.id !== SOFT_SKILLS && !chosen.has(skill.id)).map((skill) => (
        <li key={skill.id}>
          <button type="button" className="jd-pick press" data-nb-book="jd" style={tint(skill.color)} onClick={() => onPick(skill.id)}>
            <SkillLogo logo={skill.logo} icon={skill.icon} size="sm" />
            <span className="min-w-0 flex-1 text-left">{skill.name[locale]}</span>
            <span className="jd-pick-count" aria-label={t.questions(counts[skill.id] ?? 0)}>
              {counts[skill.id] ?? 0}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
