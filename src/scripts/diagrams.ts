import mermaid from "mermaid";

// Tách riêng để chỉ bài nào có sơ đồ mới phải tải thư viện này.
export async function startDiagrams(blocks: HTMLElement[]) {
  const figures = blocks.map((block) => {
    const figure = document.createElement("figure");
    figure.className = "diagram";
    figure.dataset.source = block.textContent ?? "";
    // Giữ đánh dấu của chế độ "Ôn nhanh" khi thay khối code bằng hình.
    if (block.hasAttribute("data-keep")) figure.setAttribute("data-keep", "");
    block.replaceWith(figure);
    return figure;
  });

  let renderCount = 0;
  const render = async () => {
    renderCount += 1;
    const isDark = document.documentElement.classList.contains("dark");
    mermaid.initialize({
      startOnLoad: false,
      theme: "base",
      fontFamily: "Be Vietnam Pro, sans-serif",
      themeVariables: isDark
        ? { background: "transparent", primaryColor: "#1b1e36", primaryTextColor: "#e9edf5", primaryBorderColor: "#6366f1", lineColor: "#a8afc4", secondaryColor: "#171a26", tertiaryColor: "#10121f" }
        : { background: "transparent", primaryColor: "#eef0ff", primaryTextColor: "#2c2c2c", primaryBorderColor: "#4f46e5", lineColor: "#5f5f6b", secondaryColor: "#f4f4f6", tertiaryColor: "#ffffff" },
    });
    for (const [index, figure] of figures.entries()) {
      const source = figure.dataset.source ?? "";
      try {
        const { svg } = await mermaid.render(`diagram-${renderCount}-${index}`, source);
        figure.innerHTML = svg;
        const naturalWidth = figure.querySelector("svg")?.viewBox.baseVal.width;
        if (naturalWidth) figure.style.setProperty("--natural-width", `${naturalWidth}px`);
      } catch {
        // Sơ đồ viết sai cú pháp thì hiện lại mã nguồn để còn biết mà sửa.
        figure.textContent = source;
        figure.classList.add("diagram-error");
      }
    }
  };

  await render();
  document.addEventListener("themechange", render);
}
