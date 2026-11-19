const isReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const COPIED_MS = 1500;

function revealOnScroll() {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((element) => {
    // Các mục liền nhau hiện lệch nhịp thay vì cùng lúc.
    const position = element.parentElement ? [...element.parentElement.children].indexOf(element) : 0;
    element.style.setProperty("--delay", `${Math.min(position, 4) * 70}ms`);
    observer.observe(element);
  });
}

function trackScroll() {
  const bar = document.querySelector<HTMLElement>("[data-progress]");
  let isQueued = false;
  const update = () => {
    isQueued = false;
    const scrollable = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.transform = `scaleX(${scrollable > 0 ? scrollY / scrollable : 0})`;
  };
  addEventListener("scroll", () => {
    if (isQueued) return;
    isQueued = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();
}

function trackOutline() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>("[data-outline] a")];
  if (!links.length) return;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const link of links) link.toggleAttribute("data-active", decodeURIComponent(link.hash.slice(1)) === entry.target.id);
      }
    },
    { rootMargin: "-15% 0px -75% 0px" },
  );
  for (const link of links) {
    const heading = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (heading) observer.observe(heading);
  }
}

function addCopyButtons() {
  const main = document.querySelector<HTMLElement>("main");
  const { copyLabel = "Copy", copiedLabel = "Copied" } = main?.dataset ?? {};
  document.querySelectorAll<HTMLElement>("pre.astro-code").forEach((block) => {
    const wrapper = document.createElement("div");
    wrapper.className = "code-block";
    block.replaceWith(wrapper);
    wrapper.append(block);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "code-copy";
    button.textContent = copyLabel;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(block.textContent ?? "");
        button.textContent = copiedLabel;
        setTimeout(() => (button.textContent = copyLabel), COPIED_MS);
      } catch {
        // Trình duyệt chặn clipboard thì nút giữ nguyên, người đọc vẫn bôi đen được.
      }
    });
    wrapper.append(button);
    if (block.dataset.language === "java" && /static\s+void\s+main\s*\(/.test(block.textContent ?? "")) addRunner(wrapper, block);
  });
}

// Code Java có hàm main: nút "Chạy thử" mở trình chạy nhúng của OneCompiler với code điền sẵn.
const RUNNER = "https://onecompiler.com/embed/java?listenToEvents=true&hideTitle=true&hideNew=true&hideNewFileOption=true&hideLanguageSelection=true&hideEditorOptions=true&fontSize=13";

function addRunner(wrapper: HTMLElement, block: HTMLElement) {
  const { runLabel = "Run", closeRunLabel = "Close" } = document.querySelector<HTMLElement>("main")?.dataset ?? {};
  const source = block.textContent ?? "";
  const className = /public\s+(?:final\s+)?class\s+(\w+)/.exec(source)?.[1] ?? /class\s+(\w+)/.exec(source)?.[1] ?? "Main";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "code-run";
  button.textContent = `▶ ${runLabel}`;
  let frame: HTMLIFrameElement | undefined;
  button.addEventListener("click", () => {
    if (frame) {
      frame.remove();
      frame = undefined;
      button.textContent = `▶ ${runLabel}`;
      return;
    }
    frame = document.createElement("iframe");
    frame.className = "code-runner";
    frame.title = runLabel;
    frame.loading = "lazy";
    frame.src = `${RUNNER}&theme=${document.documentElement.classList.contains("dark") ? "dark" : "light"}`;
    const current = frame;
    // Editor trong iframe khởi tạo chậm hơn sự kiện load, nên gửi code vài lần cho chắc.
    current.addEventListener("load", () => {
      for (const delay of [0, 800, 2000, 4000]) {
        setTimeout(() => current.contentWindow?.postMessage({ eventType: "populateCode", language: "java", files: [{ name: `${className}.java`, content: source }] }, "*"), delay);
      }
    });
    wrapper.after(current);
    button.textContent = `✕ ${closeRunLabel}`;
  });
  wrapper.append(button);
}

async function bootDiagrams() {
  const blocks = [...document.querySelectorAll<HTMLElement>("pre:has(> code.language-mermaid)")];
  if (!blocks.length) return;
  try {
    const { startDiagrams } = await import("./diagrams");
    await startDiagrams(blocks);
  } catch {
    // Không tải được thì giữ nguyên mã sơ đồ dạng chữ.
  }
}

trackScroll();
trackOutline();
addCopyButtons();
bootDiagrams();
if (!isReducedMotion) revealOnScroll();
