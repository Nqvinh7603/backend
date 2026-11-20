import mermaid from "mermaid";

// Tách riêng để chỉ bài nào có sơ đồ mới phải tải thư viện này.
// Màu từng nhánh của mindmap (cScale*) và nút gốc (git0); mặc định của Mermaid ra đen trên nền tối.
function branches(isDark: boolean) {
  const fills = isDark ? ["#2b2f63", "#1f4a46", "#4a3520", "#46244a", "#24405e", "#3b4a1f"] : ["#e0e4ff", "#d6f2ee", "#fbe8d0", "#f1dcf5", "#dbeafe", "#e6f2d3"];
  const text = isDark ? "#e9edf5" : "#2c2c2c";
  const vars: Record<string, string> = { git0: isDark ? "#4f46e5" : "#c7ccff", gitBranchLabel0: text };
  for (let i = 0; i < 12; i++) {
    vars[`cScale${i}`] = fills[i % fills.length];
    vars[`cScaleLabel${i}`] = text;
  }
  return vars;
}

// Sơ đồ rộng hơn mức này (px) mà ép vào một cột thì chữ nhỏ dưới ~10px, nên cho ô chiếm cả hàng.
const SHEET_COLUMN_WIDTH = 760;

// Ô rộng chiếm cả hàng; ô đứng một mình ngay trước nó (hoặc ô lẻ cuối cùng) cũng cho rộng ra để lưới không bị hở.
function balanceSheet() {
  const blocks = [...document.querySelectorAll<HTMLElement>(".notebook-grid > .nb-block")];
  let column = 0;
  blocks.forEach((block, index) => {
    if (block.hasAttribute("data-wide")) {
      if (column === 1) blocks[index - 1].setAttribute("data-wide", "");
      column = 0;
    } else column = (column + 1) % 2;
  });
  if (column === 1) blocks.at(-1)?.setAttribute("data-wide", "");
}

export async function startDiagrams(blocks: HTMLElement[]) {
  const figures = blocks.map((block) => {
    const figure = document.createElement("figure");
    figure.className = "diagram";
    figure.dataset.source = block.textContent ?? "";
    block.replaceWith(figure);
    return figure;
  });

  let renderCount = 0;
  const render = async () => {
    renderCount += 1;
    // Mermaid đo chữ để vẽ khung: phải có font vẽ tay trước, nếu không khung lệch chữ.
    await document.fonts.load("16px 'Patrick Hand'", "Tiếng Việt").catch(() => undefined);
    const isDark = document.documentElement.classList.contains("dark");
    const themeVariables = isDark
      ? { background: "transparent", primaryColor: "#1b1e36", primaryTextColor: "#e9edf5", primaryBorderColor: "#6366f1", lineColor: "#a8afc4", secondaryColor: "#171a26", tertiaryColor: "#10121f", ...branches(true) }
      : { background: "transparent", primaryColor: "#eef0ff", primaryTextColor: "#2c2c2c", primaryBorderColor: "#4f46e5", lineColor: "#5f5f6b", secondaryColor: "#f4f4f6", tertiaryColor: "#ffffff", ...branches(false) };
    // Sơ đồ trong trang tóm tắt nằm trong nửa trang: vẽ gọn (khoảng cách hẹp, hộp nhỏ) để vừa cột mà chữ vẫn đủ lớn.
    const initialize = (isCompact: boolean) =>
      mermaid.initialize({
        startOnLoad: false,
        theme: "base",
        // Nét vẽ tay như bảng trắng: dễ nhìn, dễ nhớ hơn khối chữ.
        look: "handDrawn",
        handDrawnSeed: 7,
        fontFamily: "Patrick Hand, Be Vietnam Pro, sans-serif",
        themeVariables,
        ...(isCompact && {
          flowchart: { nodeSpacing: 22, rankSpacing: 30, padding: 8, wrappingWidth: 150 },
          sequence: { actorMargin: 16, width: 104, height: 38, messageMargin: 24, boxMargin: 6, noteMargin: 6, diagramMarginX: 8, diagramMarginY: 8 },
          state: { padding: 6 },
        }),
      });
    let isCompact: boolean | undefined;
    for (const [index, figure] of figures.entries()) {
      const source = figure.dataset.source ?? "";
      const inSheet = Boolean(figure.closest(".nb-visual"));
      if (inSheet !== isCompact) initialize((isCompact = inSheet));
      try {
        const { svg } = await mermaid.render(`diagram-${renderCount}-${index}`, source);
        figure.innerHTML = svg;
        const naturalWidth = figure.querySelector("svg")?.viewBox.baseVal.width;
        if (naturalWidth) figure.style.setProperty("--natural-width", `${naturalWidth}px`);
        // Trong trang tóm tắt, sơ đồ rộng hơn một cột thì cho ô chiếm cả hai cột.
        if (naturalWidth && naturalWidth > SHEET_COLUMN_WIDTH) figure.closest<HTMLElement>(".nb-block")?.setAttribute("data-wide", "");
      } catch {
        // Sơ đồ viết sai cú pháp thì hiện lại mã nguồn để còn biết mà sửa.
        figure.textContent = source;
        figure.classList.add("diagram-error");
      }
    }
  };

  await render();
  balanceSheet();
  document.addEventListener("themechange", render);
}
