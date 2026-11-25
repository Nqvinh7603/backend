"use client";

import { useEffect, useSyncExternalStore } from "react";

// Vẽ các khối <pre class="mermaid-source"> trong thân bài. Thư viện chỉ tải khi trang có sơ đồ.
export function MermaidDiagrams() {
  // Đọc thẳng class "dark" trên <html> (next-themes gắn nó), để sơ đồ vẽ lại đúng lúc nền đổi.
  const isDark = useSyncExternalStore(subscribeTheme, () => document.documentElement.classList.contains("dark"), () => false);

  useEffect(() => {
    const sources = [...document.querySelectorAll<HTMLElement>("[data-diagram-source], pre.mermaid-source")];
    if (sources.length === 0) return;
    let isCancelled = false;
    void (async () => {
      const { default: mermaid } = await import("mermaid");
      // Mermaid đo chữ để tính kích thước ô. Đo khi Inter (nhất là phần dấu tiếng Việt) chưa tải xong thì ô bị tính
      // theo font dự phòng, hẹp hơn, và chữ bị cắt. Nên chờ font tải xong và đưa tên font thật thay vì biến CSS.
      const fontFamily = getComputedStyle(document.body).fontFamily || "sans-serif";
      const sample = sources.map((element) => element.dataset.diagramSource ?? element.textContent ?? "").join(" ").slice(0, 2000);
      await Promise.all([document.fonts.load(`16px ${fontFamily}`, sample), document.fonts.load(`600 16px ${fontFamily}`, sample)]).catch(() => undefined);
      await document.fonts.ready;
      if (isCancelled) return;
      mermaid.initialize({
        startOnLoad: false,
        theme: "base",
        flowchart: { curve: "linear" },
        fontFamily,
        themeVariables: isDark
          ? { background: "transparent", primaryColor: "#14213d", primaryTextColor: "#e6eaf3", primaryBorderColor: "#60a5fa", lineColor: "#9aa3b6", secondaryColor: "#161c29", tertiaryColor: "#10151f", clusterBkg: "#10151f", clusterBorder: "#3a4254", titleColor: "#e6eaf3", textColor: "#e6eaf3", nodeTextColor: "#e6eaf3" }
          : { background: "transparent", primaryColor: "#eaf0fd", primaryTextColor: "#131a2b", primaryBorderColor: "#1e40af", lineColor: "#576074", secondaryColor: "#f1f3f6", tertiaryColor: "#ffffff", clusterBkg: "#fafbfc", clusterBorder: "#cdd2dc", titleColor: "#131a2b", textColor: "#131a2b", nodeTextColor: "#131a2b" },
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
  }, [isDark]);

  return null;
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
