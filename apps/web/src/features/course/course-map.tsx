import "./course-map.css";
import type { CSSProperties } from "react";
import type { CoursePart } from "./catalog/types";

// Các phần của khoá, mỗi phần một ô có logo công nghệ. Dùng trên thẻ ở trang danh sách và ở trang giới thiệu.
export function CourseMap({ parts, className }: { parts: CoursePart[]; className?: string }) {
  return (
    <div className={`cm ${className ?? ""}`}>
      <ol data-parts={parts.length} style={{ "--cm-parts": parts.length } as CSSProperties}>
        {parts.map((part, index) => (
          <li key={part.title} className="cm-part" style={{ "--tech": part.logos[0].color, "--cm-i": index } as CSSProperties}>
            <span className="cm-logos">
              {part.logos.map((logo) => (
                <span key={logo.file} className="cm-logo">
                  {/* eslint-disable-next-line @next/next/no-img-element -- logo SVG tĩnh, không cần next/image */}
                  <img src={`/icons/logos/${logo.file}.svg`} alt={logo.label} width={24} height={24} />
                </span>
              ))}
            </span>
            <span className="cm-title">{part.title}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
