import type { Heading } from "@/features/posts/server/markdown";
import { cn } from "@/lib/utils";

export function TableOfContents({ headings, title }: { headings: Heading[]; title: string }) {
  if (headings.length < 2) return null;
  return (
    <nav aria-label={title} className="text-sm">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</p>
      <ul className="mt-3 flex flex-col gap-1 border-l border-border">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a href={`#${heading.id}`} className={cn("-ml-px block border-l border-transparent py-1 pl-3 leading-snug text-muted-foreground transition-colors hover:border-foreground hover:text-foreground", heading.depth === 3 && "pl-6")}>
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
