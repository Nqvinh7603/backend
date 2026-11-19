// Thẻ học: mỗi mục ## của bài là một thẻ. Mặt trước là tiêu đề mục (câu gợi nhớ), mặt sau là các phần
// "Ôn nhanh" của mục đó (dòng Ý chính, sơ đồ, bảng). Thẻ cuối là Tổng kết: khung Nhớ nhanh, sơ đồ tóm tắt, Ghi nhớ.
// Không chép nội dung: chỉ bật/tắt thuộc tính data-on / data-revealed trên chính các phần tử của bài.

type Card = { heading?: HTMLElement; parts: HTMLElement[] };

export function startCards(article: HTMLElement) {
  const children = [...article.children] as HTMLElement[];
  const bySection = new Map<string, HTMLElement[]>();
  for (const el of children) {
    const key = el.dataset.sec ?? "";
    bySection.set(key, [...(bySection.get(key) ?? []), el]);
  }

  const deck: Card[] = [];
  for (const [key, elements] of bySection) {
    if (key === "0" || key === "recap") continue;
    const heading = elements.find((el) => el.tagName === "H2");
    // Mục bị bỏ qua ở bản Ôn nhanh (bài tập, phỏng vấn, từ vựng) không có phần nào được giữ.
    const parts = elements.filter((el) => el !== heading && el.hasAttribute("data-keep"));
    if (heading && parts.length) deck.push({ heading, parts });
  }
  const recap = [...(bySection.get("0") ?? []), ...(bySection.get("recap") ?? [])].filter(
    (el) => el.classList.contains("summary-box") || el.matches("pre:has(> code.language-mermaid), figure.diagram") || (el.dataset.sec === "recap" && el.hasAttribute("data-keep")),
  );

  const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector);
  const action = (name: string) => $<HTMLButtonElement>(`[data-card-action="${name}"]`)!;
  const indexLabel = $("[data-card-index]")!;
  const totalLabel = $("[data-card-total]")!;
  const bar = $("[data-card-bar]")!;
  const prompt = $("[data-card-prompt]")!;
  const result = $("[data-card-result]")!;

  let order = deck.map((_, i) => i);
  let position = 0;
  let revealed = false;
  const remembered = new Set<number>();
  let readHandler: (heading: HTMLElement) => void = () => {};

  const atRecap = () => position >= order.length;

  function render() {
    for (const el of children) el.removeAttribute("data-on");
    article.toggleAttribute("data-revealed", revealed || atRecap());
    if (atRecap()) {
      for (const el of recap) el.setAttribute("data-on", "");
    } else {
      const card = deck[order[position]];
      card.heading?.setAttribute("data-on", "");
      for (const el of card.parts) el.setAttribute("data-on", "");
    }
    const total = order.length + 1;
    indexLabel.textContent = String(Math.min(position + 1, total));
    totalLabel.textContent = String(total);
    bar.style.width = `${(Math.min(position + 1, total) / total) * 100}%`;
    prompt.hidden = atRecap() || revealed;
    action("reveal").hidden = atRecap() || revealed;
    action("again").hidden = atRecap() || !revealed;
    action("got").hidden = atRecap() || !revealed;
    action("read").hidden = atRecap();
    action("prev").hidden = position === 0;
    result.hidden = !atRecap();
    action("restart").hidden = !atRecap();
    action("retry").hidden = !atRecap() || remembered.size === deck.length;
    if (atRecap()) result.textContent = (result.dataset.template ?? "{got}/{total}").replace("{got}", String(remembered.size)).replace("{total}", String(deck.length));
  }

  function go(next: number) {
    position = Math.max(0, Math.min(next, order.length));
    revealed = false;
    render();
    // Đưa thẻ mới lên đầu màn hình (chừa chỗ cho header và thanh tiến độ).
    const top = indexLabel.getBoundingClientRect().top + scrollY - 96;
    if (Math.abs(scrollY - top) > 40) scrollTo({ top: Math.max(0, top) });
  }

  function answer(isRemembered: boolean) {
    const id = order[position];
    if (isRemembered) remembered.add(id);
    else remembered.delete(id);
    go(position + 1);
  }

  action("reveal").addEventListener("click", () => {
    revealed = true;
    render();
  });
  action("got").addEventListener("click", () => answer(true));
  action("again").addEventListener("click", () => answer(false));
  action("prev").addEventListener("click", () => go(position - 1));
  action("read").addEventListener("click", () => {
    const heading = deck[order[position]]?.heading;
    if (heading) readHandler(heading);
  });
  action("restart").addEventListener("click", () => {
    order = deck.map((_, i) => i);
    remembered.clear();
    go(0);
  });
  action("retry").addEventListener("click", () => {
    order = deck.map((_, i) => i).filter((i) => !remembered.has(i));
    go(0);
  });

  // Phím tắt khi đang ở chế độ thẻ: Space/Enter xem đáp án, → nhớ rồi, ← quay lại.
  document.addEventListener("keydown", (event) => {
    if (article.dataset.mode !== "cards" || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if ((event.key === " " || event.key === "Enter") && !revealed && !atRecap() && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      revealed = true;
      render();
    } else if (event.key === "ArrowRight" && revealed) answer(true);
    else if (event.key === "ArrowLeft" && position > 0) go(position - 1);
  });

  return {
    show: render,
    onReadSection(handler: (heading: HTMLElement) => void) {
      readHandler = handler;
    },
  };
}
