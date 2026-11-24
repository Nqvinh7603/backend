"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";

// Vẽ các khối <pre class="mermaid-source"> trong thân bài. Thư viện chỉ tải khi trang có sơ đồ.
export function MermaidDiagrams() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const sources = [...document.querySelectorAll<HTMLElement>("[data-diagram-source], pre.mermaid-source")];
    if (sources.length === 0) return;
    let isCancelled = false;
    void (async () => {
      const { default: mermaid } = await import("mermaid");
      const isDark = resolvedTheme === "dark";
      mermaid.initialize({
        startOnLoad: false,
        theme: "base",
        fontFamily: "var(--font-app), sans-serif",
        themeVariables: isDark
          ? { background: "transparent", primaryColor: "#14213d", primaryTextColor: "#eceefa", primaryBorderColor: "#60a5fa", lineColor: "#a3a8c2", secondaryColor: "#171a26", tertiaryColor: "#10121f" }
          : { background: "transparent", primaryColor: "#e8eefb", primaryTextColor: "#1f2133", primaryBorderColor: "#1e40af", lineColor: "#626679", secondaryColor: "#f1f2f8", tertiaryColor: "#ffffff" },
      });
      for (const [index, element] of sources.entries()) {
        if (isCancelled) return;
        const source = element.dataset.diagramSource ?? element.textContent ?? "";
        const figure = element.tagName === "PRE" ? document.createElement("figure") : element;
        figure.className = "diagram";
        figure.dataset.diagramSource = source;
        try {
          const { svg } = await mermaid.render(`diagram-${index}-${Date.now()}`, source);
          figure.innerHTML = svg;
        } catch {
          figure.textContent = source;
        }
        if (element !== figure) element.replaceWith(figure);
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [resolvedTheme]);

  return null;
}
