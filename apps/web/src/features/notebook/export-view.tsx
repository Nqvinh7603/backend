import type { Locale } from "@/lib/i18n";
import { isWritten, localNotebook, NOTEBOOKS } from "./catalog";
import { handFont } from "./font";
import { NotebookSheet } from "./notebook-sheet";
import { SketchFilter } from "./sketch";
import { notebookStrings } from "./strings";

// Bản xuất ảnh (công cụ của chủ site, scripts/export-notebook.mjs): mọi trang đã viết của mọi cuốn, bản đầy đủ, luôn sáng,
// mỗi trang rộng 1080px. Một lớp phủ cố định che khung app; script chụp từng [data-nb-sheet].
export function NotebookExport({ locale }: { locale: Locale }) {
  const text = notebookStrings(locale);
  return (
    <div data-nb-export-root className={`${handFont.variable} fixed inset-0 z-[200] overflow-auto bg-white`}>
      <SketchFilter />
      <div className="flex w-[1080px] flex-col gap-10">
        {NOTEBOOKS.filter((notebook) => notebook.pages.some(isWritten)).flatMap((notebook) => {
          const local = localNotebook(notebook, locale);
          return local.pages
            .filter((page) => !page.soon)
            .map((page) => (
              <div key={`${notebook.id}-${page.id}`} data-export-name={`${notebook.id}-${String(page.index + 1).padStart(2, "0")}-${page.id}`}>
                <NotebookSheet bookId={local.id} bookTitle={local.title} page={page} pageCount={local.pages.length} text={text} isExport />
              </div>
            ));
        })}
      </div>
    </div>
  );
}
