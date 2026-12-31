import { NotebookCover, type CoverId } from "@/features/notebook/notebook-cover";
import { TechMark, techStyle, type TechArtId } from "@/features/interview/tech-logo";
import { PlanArt } from "@/features/pro/plan-art";
import { TIER_COVERS } from "@/features/pro/tier-covers";
import { cn } from "@/lib/utils";
import type { CartProduct } from "./products";
import "@/features/notebook/notebook.css";

// Hình của món trong giỏ: sổ tay là bìa thật, khoá học là logo công nghệ chính, gói là hình và màu của gói đó ở trang giá.
export function ItemArt({ product, className }: { product: CartProduct; className?: string }) {
  if (product.kind === "notebook" || product.kind === "combo") return <NotebookCover id={(product.notebook ?? "all") as CoverId} className={cn("w-16 shrink-0 rounded-md sm:w-20", className)} />;
  const plate = cn("grid size-16 shrink-0 place-items-center overflow-clip rounded-xl sm:size-24", className);
  if (product.kind === "course") {
    const logo: TechArtId = product.course === "git" ? "git" : "spring";
    return (
      <span aria-hidden="true" style={techStyle(logo)} className={cn(plate, "bg-[color-mix(in_srgb,var(--tech)_10%,var(--card))]")}>
        <TechMark art={logo} className="size-9 sm:size-12" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" data-nb-book={TIER_COVERS[product.kind]} className={cn(plate, "bg-(--nb-soft)")}>
      <PlanArt art={product.kind === "max" ? "diff" : "cards"} className="w-12 sm:w-18" />
    </span>
  );
}
