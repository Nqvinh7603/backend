import type { CSSProperties } from "react";
import { TechMark, techStyle, type TechArtId } from "@/features/interview/tech-logo";
import { NotebookCover, type CoverId } from "@/features/notebook/notebook-cover";
import { PlanArt } from "@/features/pro/plan-art";
import { TIER_COVERS } from "@/features/pro/tier-covers";
import { cn } from "@/lib/utils";
import type { CartProduct } from "./products";
import "@/features/notebook/notebook.css";

const COURSE_LOGOS: Record<string, TechArtId[]> = { git: ["git", "actions"], ewallet: ["spring", "java", "database", "aws"] };
const PLAN_LOGOS: TechArtId[] = ["java", "spring", "database", "memory", "distributed", "devops", "kubernetes", "aws", "git"];
const LOGO_NAMES: Partial<Record<TechArtId, string>> = { java: "Java", spring: "Spring", database: "PostgreSQL", memory: "Redis", distributed: "Kafka", devops: "Docker", kubernetes: "Kubernetes", aws: "AWS", git: "Git", actions: "GitHub Actions" };

const courseLogo = (product: CartProduct): TechArtId => (product.course === "git" ? "git" : "spring");

/** Màu của món: gói theo màu ở trang giá, khoá học theo logo chính, sổ tay theo bìa. Gắn cùng class ct (tile-surface.css). */
export function productTone(product: CartProduct): { "data-nb-book": string; style?: CSSProperties } {
  if (product.kind === "pro" || product.kind === "max") return { "data-nb-book": TIER_COVERS[product.kind] };
  if (product.kind === "course") return { "data-nb-book": "spring", style: techStyle(courseLogo(product)) };
  return { "data-nb-book": product.notebook ?? "all" };
}

// Hình của món trong giỏ: sổ tay là bìa thật, khoá học là logo công nghệ chính, gói là hình của gói đó ở trang giá. Bề rộng do nơi dùng đặt.
export function ItemArt({ product, className }: { product: CartProduct; className?: string }) {
  if (product.kind === "notebook" || product.kind === "combo") return <NotebookCover id={(product.notebook ?? "all") as CoverId} className={cn("shrink-0 rounded-md", className)} />;
  if (product.kind === "course") return <TechPlate logo={courseLogo(product)} className={className} />;
  return <PlanArt art={product.kind === "max" ? "diff" : "cards"} className={cn("shrink-0", className)} />;
}

/** Logo công nghệ. Nền tối có phiến sáng phía sau vì vài logo màu đen. */
export function TechPlate({ logo, className }: { logo: TechArtId; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("block shrink-0 dark:rounded-xl dark:bg-[#f1f4f9] dark:p-1.5", className)}>
      <TechMark art={logo} className="size-full" />
    </span>
  );
}

/** Dãy logo những công nghệ có trong gói hoặc khoá. */
export function TechStrip({ product, label }: { product: CartProduct; label: (names: string) => string }) {
  const logos = product.kind === "notebook" ? [] : product.kind === "course" ? (COURSE_LOGOS[product.course ?? ""] ?? ["java", "spring"]) : PLAN_LOGOS;
  if (!logos.length) return null;
  return (
    <ul role="img" aria-label={label(logos.map((logo) => LOGO_NAMES[logo]).join(", "))} className="flex flex-wrap gap-2">
      {logos.map((logo) => (
        <li key={logo} className="grid size-10 place-items-center rounded-xl border border-border bg-white dark:bg-[#f1f4f9]">
          <TechMark art={logo} className="size-6" />
        </li>
      ))}
    </ul>
  );
}
