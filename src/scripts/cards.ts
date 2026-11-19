import { logActivity } from "./progress";

// Thẻ học: bài thành một bộ thẻ, mỗi thẻ có mặt trước (câu gợi nhớ / đề bài / câu hỏi) và mặt sau (đáp án).
// - Toàn cảnh: thẻ đầu là sơ đồ tóm tắt cả bài.
// - Khái niệm: mỗi mục ## là một thẻ; mục có từ 2 mục con ### thì mỗi mục con là một thẻ.
// - Thực hành: mỗi bài tập ### là một thẻ; mặt trước là đề, mặt sau là lời giải (khối Đào sâu mở sẵn).
// - Phỏng vấn: mỗi câu hỏi là một thẻ; lật thẻ là mở câu trả lời.
// Thẻ cuối là Tổng kết: khung Nhớ nhanh, sơ đồ tóm tắt, Ghi nhớ.
// Không chép nội dung: chỉ bật/tắt thuộc tính data-on / data-front / data-revealed trên chính các phần tử của bài.

type Group = "overview" | "concept" | "practice" | "interview";
type Card = { group: Group; heading?: HTMLElement; context?: string; front: HTMLElement[]; back: HTMLElement[] };

const isDiagram = (el: HTMLElement) => el.matches("pre:has(> code.language-mermaid), figure.diagram");
const isBody = (el: HTMLElement) => /^(P|UL|OL|TABLE|PRE|FIGURE|BLOCKQUOTE|DETAILS|ASIDE|DIV)$/.test(el.tagName);

// Chia một dãy phần tử theo tiêu đề ### (phần trước tiêu đề ### đầu tiên là "lead").
function splitByH3(elements: HTMLElement[]) {
  const lead: HTMLElement[] = [];
  const subs: { heading: HTMLElement; items: HTMLElement[] }[] = [];
  for (const el of elements) {
    if (el.tagName === "H3") subs.push({ heading: el, items: [] });
    else if (subs.length) subs.at(-1)!.items.push(el);
    else lead.push(el);
  }
  return { lead, subs };
}

function buildDeck(children: HTMLElement[]) {
  const sections = new Map<string, HTMLElement[]>();
  for (const el of children) {
    const key = el.dataset.sec ?? "";
    sections.set(key, [...(sections.get(key) ?? []), el]);
  }
  const deck: Card[] = [];
  // Thẻ đầu: sơ đồ tóm tắt cả bài (nếu có), xem ngay không cần lật.
  const overview = (sections.get("0") ?? []).filter((el) => isDiagram(el));
  if (overview.length) deck.push({ group: "overview", front: overview, back: [] });
  for (const elements of sections.values()) {
    const group = elements[0]?.dataset.group;
    const heading = elements.find((el) => el.tagName === "H2");
    if (!heading) continue;
    const rest = elements.filter((el) => el !== heading);
    const { lead, subs } = splitByH3(rest);

    if (group === "concept") {
      if (subs.length >= 2) {
        // Mục lớn: thẻ đầu là ý chính của mục (nếu có), sau đó mỗi mục con một thẻ với đoạn mở đầu + danh sách + bảng/sơ đồ.
        const leadBack = lead.filter((el) => el.hasAttribute("data-keep"));
        if (leadBack.length) deck.push({ group, heading, front: [heading], back: leadBack });
        for (const sub of subs) {
          const firstText = sub.items.find((el) => el.tagName === "P");
          const firstList = sub.items.find((el) => /^(UL|OL)$/.test(el.tagName));
          const visuals = sub.items.filter((el) => el.tagName === "TABLE" || isDiagram(el));
          const back = sub.items.filter((el) => el === firstText || el === firstList || visuals.includes(el) || el.hasAttribute("data-keep"));
          if (back.length) deck.push({ group, heading: sub.heading, context: heading.textContent ?? "", front: [sub.heading], back });
        }
      } else {
        const back = rest.filter((el) => el.hasAttribute("data-keep"));
        if (back.length) deck.push({ group, heading, front: [heading], back });
      }
    } else if (group === "practice") {
      for (const sub of subs) {
        // Đề bài: các đoạn trước khối code / lời giải đầu tiên. Lời giải: phần còn lại.
        const cut = sub.items.findIndex((el) => el.tagName === "DETAILS" || el.tagName === "PRE" || el.classList.contains("code-block"));
        const statement = cut === -1 ? sub.items : sub.items.slice(0, cut);
        const solution = cut === -1 ? [] : sub.items.slice(cut);
        if (statement.length || solution.length) deck.push({ group, heading: sub.heading, context: heading.textContent ?? "", front: [sub.heading, ...statement.filter(isBody)], back: solution });
      }
    } else if (group === "interview") {
      for (const question of rest.filter((el) => el.matches("details.callout"))) {
        deck.push({ group, heading, front: [question], back: [] });
      }
    }
  }
  return { deck, sections };
}

// Sơ đồ được vẽ thay chỗ khối code, khối code được bọc thêm nút Sao chép: luôn bật/tắt trên con trực tiếp của bài.
function live(article: HTMLElement, el: HTMLElement): HTMLElement | undefined {
  let node: HTMLElement | undefined = el;
  while (node && !node.isConnected) node = (node as HTMLElement & { replacement?: HTMLElement }).replacement;
  while (node && node.parentElement !== article) node = node.parentElement ?? undefined;
  return node;
}

export function startCards(article: HTMLElement) {
  const children = [...article.children] as HTMLElement[];
  const { deck, sections } = buildDeck(children);
  const recap = [...(sections.get("0") ?? []), ...(sections.get("recap") ?? [])].filter(
    (el) => el.classList.contains("summary-box") || isDiagram(el) || (el.dataset.sec === "recap" && el.hasAttribute("data-keep")),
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
    for (const el of [...article.children] as HTMLElement[]) {
      el.removeAttribute("data-on");
      el.removeAttribute("data-front");
      el.removeAttribute("data-first");
    }
    const card = atRecap() ? undefined : deck[order[position]];
    const isOverview = card?.group === "overview";
    article.toggleAttribute("data-revealed", revealed || atRecap() || isOverview);
    const resolve = (list: HTMLElement[]) => list.map((el) => live(article, el)).filter((el): el is HTMLElement => !!el);
    const shown = resolve(card ? [...card.front, ...card.back] : recap);
    for (const el of shown) el.setAttribute("data-on", "");
    for (const el of resolve(card?.front ?? recap)) el.setAttribute("data-front", "");
    shown[0]?.setAttribute("data-first", "");
    // Lật thẻ thì mở luôn lời giải gập (Đào sâu) và câu trả lời phỏng vấn; úp thẻ thì gập lại.
    if (card) for (const el of shown) if (el instanceof HTMLDetailsElement) el.open = revealed;
    prompt.textContent = card ? (card.context && card.group === "concept" ? `${card.context.replace(/^\d+\.\s*/, "")} · ` : "") + (prompt.dataset[card.group] ?? "") : "";
    const total = order.length + 1;
    indexLabel.textContent = String(Math.min(position + 1, total));
    totalLabel.textContent = String(total);
    bar.style.width = `${(Math.min(position + 1, total) / total) * 100}%`;
    prompt.hidden = atRecap();
    action("reveal").hidden = atRecap() || revealed || isOverview;
    action("next").hidden = !isOverview;
    action("again").hidden = atRecap() || !revealed || isOverview;
    action("got").hidden = atRecap() || !revealed || isOverview;
    action("read").hidden = atRecap() || card?.group !== "concept";
    action("prev").hidden = position === 0;
    result.hidden = !atRecap();
    action("restart").hidden = !atRecap();
    action("retry").hidden = !atRecap() || remembered.size === deck.filter((c) => c.group !== "overview").length;
    if (atRecap()) result.textContent = (result.dataset.template ?? "{got}/{total}").replace("{got}", String(remembered.size)).replace("{total}", String(deck.filter((c) => c.group !== "overview").length));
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
    logActivity("cards");
    // Lật hết bộ thẻ của bài thì tính là đã học xong một chủ đề hôm nay.
    if (position === order.length - 1) logActivity("topics", article.dataset.reading);
    if (isRemembered) remembered.add(id);
    else remembered.delete(id);
    go(position + 1);
  }

  action("reveal").addEventListener("click", () => {
    revealed = true;
    render();
  });
  action("got").addEventListener("click", () => answer(true));
  action("next").addEventListener("click", () => go(position + 1));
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
    order = deck.map((_, i) => i).filter((i) => deck[i].group !== "overview" && !remembered.has(i));
    go(0);
  });

  // Phím tắt khi đang ở chế độ thẻ: Space/Enter xem đáp án, → nhớ rồi, ← quay lại.
  document.addEventListener("keydown", (event) => {
    if (article.dataset.mode !== "cards" || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if ((event.key === " " || event.key === "Enter") && !revealed && !atRecap() && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      revealed = true;
      render();
    } else if (event.key === "ArrowRight" && deck[order[position]]?.group === "overview") go(position + 1);
    else if (event.key === "ArrowRight" && revealed) answer(true);
    else if (event.key === "ArrowLeft" && position > 0) go(position - 1);
  });

  return {
    show: render,
    onReadSection(handler: (heading: HTMLElement) => void) {
      readHandler = handler;
    },
  };
}
