// Rút mục "Từ vựng tiếng Anh" / "Useful phrases for interviews" ở cuối bài thành dữ liệu cho mục Từ vựng.
// Định dạng thật trong src/content/posts (kiểm 26/11/2026):
//   vi: bảng 4 cột | Term | Phát âm | Nghĩa | Ví dụ câu … |, có bài bọc trong ::::deep[…] … ::::
//   en: danh sách câu mẫu - "We use cache-aside, …" (có **đậm**); một bài vi cũng có danh sách câu mẫu.
// Mục kéo tới H1/H2 kế tiếp, vạch `---` hoặc hết bài (giống vocab.ts ở features/posts/server). Dòng chữ thường trong mục
// (vd. "Tiếp theo: …") không phải từ vựng, bỏ qua. Dòng bảng lỗi (thiếu cột, thiếu nghĩa) ghi vào `issues`, không làm hỏng build.
// Hàm thuần, không đọc file, để test được.

export const VOCAB_HEADING = /^(từ vựng tiếng anh|useful phrases for interviews)\s*$/i;

export type RawTerm = { term: string; ipa?: string; meaning: string; example?: string };
export type Extracted = { terms: RawTerm[]; phrases: string[]; issues: string[] };

export type VocabTerm = { id: string; term: string; ipa?: string; meanings: string[]; examples: string[]; posts: string[]; stages: string[] };
export type VocabPhrase = { id: string; text: string; posts: string[]; stages: string[] };
export type VocabData = { terms: VocabTerm[]; phrases: VocabPhrase[]; posts: Record<string, string> };
export type VocabSource = { slug: string; body: string };

function sectionLines(markdown: string): string[] {
  const out: string[] = [];
  let fence: string | null = null;
  let isInside = false;
  for (const line of markdown.split("\n")) {
    if (!fence && /^(```|~~~)/.test(line)) fence = line.slice(0, 3);
    else if (fence && line.startsWith(fence)) fence = null;
    else if (!fence) {
      if (/^##\s/.test(line) && VOCAB_HEADING.test(line.replace(/^##\s+/, "").trim())) {
        isInside = true;
        continue;
      }
      if (isInside && (/^#{1,2}\s/.test(line) || /^(---|\*\*\*|___)\s*$/.test(line))) isInside = false;
    }
    if (isInside) out.push(line);
  }
  return out;
}

// Ô bảng: tách theo | nhưng giữ \| và | nằm trong `code`.
function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let isCode = false;
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    if (char === "\\" && body[i + 1] === "|") {
      cell += "|";
      i++;
    } else if (char === "`") {
      isCode = !isCode;
      cell += char;
    } else if (char === "|" && !isCode) {
      cells.push(cell.trim());
      cell = "";
    } else cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

// Bỏ ngoặc kép bao quanh câu ví dụ.
export function unquote(text: string) {
  const trimmed = text.trim();
  const match = trimmed.match(/^["“]([\s\S]*)["”]$/);
  return (match ? match[1] : trimmed).trim();
}

// Tên thuật ngữ thuần chữ (bỏ **, `, _ của Markdown).
export function plainTerm(text: string) {
  return text.replace(/\*\*|`|(^|\s)_|_(\s|$)/g, "$1$2").replace(/\s+/g, " ").trim();
}

const isSeparatorRow = (cells: string[]) => cells.every((cell) => /^:?-{2,}:?$/.test(cell));

export function extractVocab(markdown: string): Extracted {
  const result: Extracted = { terms: [], phrases: [], issues: [] };
  let header: string[] | null = null;
  let item: string | null = null;
  const flushItem = () => {
    if (item !== null) {
      const text = unquote(item);
      if (text) result.phrases.push(text);
      else result.issues.push("empty list item");
    }
    item = null;
  };
  for (const line of sectionLines(markdown)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("|")) {
      flushItem();
      const cells = splitRow(trimmed);
      if (!header) {
        header = cells;
        continue;
      }
      if (isSeparatorRow(cells)) continue;
      if (cells.length < 3) {
        result.issues.push(`row with ${cells.length} cells: ${trimmed.slice(0, 80)}`);
        continue;
      }
      // 4 cột: term | phát âm | nghĩa | ví dụ. 3 cột (không có phát âm): term | nghĩa | ví dụ.
      const [term, ipa, meaning, example] = cells.length >= 4 ? cells : [cells[0], "", cells[1], cells[2]];
      const name = plainTerm(term);
      if (!name || !meaning) {
        result.issues.push(`row without term or meaning: ${trimmed.slice(0, 80)}`);
        continue;
      }
      result.terms.push({ term: name, ipa: ipa || undefined, meaning, example: example ? unquote(example) || undefined : undefined });
      continue;
    }
    header = null;
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    if (bullet) {
      flushItem();
      item = bullet[1];
    } else if (item !== null && /^\s+\S/.test(line)) item += ` ${trimmed}`;
    else flushItem();
  }
  flushItem();
  return result;
}

// Khoá dùng để gộp và làm id thẻ ôn: chữ thường, bỏ dấu, nối bằng "-" ("Fan-out" và "fan out" là một).
export function termSlug(term: string) {
  return term
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Khoá gộp câu mẫu: bỏ **, dấu câu và khoảng trắng thừa.
function phraseKey(text: string) {
  return text.replace(/\*\*/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Id ngắn, ổn định cho câu mẫu (FNV-1a 32 bit, base 36).
function hashKey(text: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

function pushUnique<T>(list: T[], value: T | undefined) {
  if (value !== undefined && value !== "" && !list.includes(value)) list.push(value);
}

// Ghép từ vựng của mọi bài thành một bộ: thuật ngữ trùng (theo termSlug) gộp nghĩa, ví dụ và bài nguồn;
// câu mẫu trùng hệt nhau gộp bài nguồn. `stageOf` trả id chặng lộ trình của bài (không có thì bài ngoài lộ trình).
export function buildVocab(sources: VocabSource[], stageOf: (slug: string) => string | undefined): { terms: VocabTerm[]; phrases: VocabPhrase[]; issues: string[] } {
  const terms = new Map<string, VocabTerm>();
  const phrases = new Map<string, VocabPhrase>();
  const issues: string[] = [];
  const phraseIds = new Set<string>();
  for (const source of sources) {
    const extracted = extractVocab(source.body);
    for (const issue of extracted.issues) issues.push(`${source.slug}: ${issue}`);
    const stage = stageOf(source.slug);
    for (const raw of extracted.terms) {
      const slug = termSlug(raw.term);
      if (!slug) {
        issues.push(`${source.slug}: term without letters: ${raw.term}`);
        continue;
      }
      let entry = terms.get(slug);
      if (!entry) {
        entry = { id: slug, term: raw.term, ipa: raw.ipa, meanings: [], examples: [], posts: [], stages: [] };
        terms.set(slug, entry);
      }
      entry.ipa ??= raw.ipa;
      pushUnique(entry.meanings, raw.meaning);
      pushUnique(entry.examples, raw.example);
      pushUnique(entry.posts, source.slug);
      pushUnique(entry.stages, stage);
    }
    for (const text of extracted.phrases) {
      const key = phraseKey(text);
      if (!key) continue;
      let entry = phrases.get(key);
      if (!entry) {
        let id = hashKey(key);
        while (phraseIds.has(id)) id += "x";
        phraseIds.add(id);
        entry = { id, text, posts: [], stages: [] };
        phrases.set(key, entry);
      }
      pushUnique(entry.posts, source.slug);
      pushUnique(entry.stages, stage);
    }
  }
  const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
  return {
    terms: [...terms.values()].sort((a, b) => collator.compare(a.term, b.term)),
    phrases: [...phrases.values()],
    issues,
  };
}

// Chữ cái nhóm của một thuật ngữ (A–Z, còn lại "#").
export function letterOf(term: string) {
  const first = term.normalize("NFD").charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "#";
}

// Chuẩn hoá để tìm: chữ thường, bỏ dấu tiếng Việt, bỏ **.
export function searchKey(text: string) {
  return text
    .replace(/\*\*/g, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

// Nghĩa hiển thị: tối đa ba nghĩa đầu (thuật ngữ dùng ở nhiều bài có thể gộp tới cả chục cách diễn đạt gần nhau).
export function meaningLine(term: Pick<VocabTerm, "meanings">, max = 3) {
  return term.meanings.slice(0, max).join("; ");
}
