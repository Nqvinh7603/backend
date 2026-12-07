// Hồ sơ dự án lưu ở API (/api/me/projects, bảng project_dossier) dưới dạng một document JSON, phiên bản 1:
//   { v: 1, stack: [{ id, ver? }], story: { <ô>: chữ }, answers: { "<chủ đề>/<slug>": "ok" | "no" } }
// API kiểm hình dạng, giới hạn (30 công nghệ, 1.000 ký tự mỗi ô, 64 KB cả document) và tự tính các số tóm tắt.

export type StackItem = { id: string; ver?: string };
export type Answer = "ok" | "no";
export type StoryKey = (typeof STORY_KEYS)[number];
export type DossierData = { v: 1; stack: StackItem[]; story: Partial<Record<StoryKey, string>>; answers: Record<string, Answer> };

export type Dossier = { id: number; title: string; data: DossierData; version: number; createdAt: string; updatedAt: string; readOnly: boolean };
export type DossierSummary = { id: number; title: string; stack: string[]; storyFilled: number; answeredOk: number; answeredNo: number; pitchWords: number; version: number; createdAt: string; updatedAt: string; readOnly: boolean };
export type DossierList = { items: DossierSummary[]; limit: number; pro: boolean };

export const LIMITS = { title: 100, stack: 30, text: 1000, freeDossiers: 1, proDossiers: 20 } as const;

// Sáu ô của tab "Kể dự án", mỗi ô một hay nhiều hộp chữ; cùng danh sách với DossierLimits.STORY_FIELDS ở API.
export const STORY_FIELDS = [
  { key: "problem", boxes: ["problem"] },
  { key: "architecture", boxes: ["architecture"] },
  { key: "role", boxes: ["mine", "team", "ai"] },
  { key: "challenge", boxes: ["situation", "task", "action", "result"] },
  { key: "scale", boxes: ["users", "rps", "p99", "data", "measure"] },
  { key: "hindsight", boxes: ["hindsight"] },
] as const;

export const STORY_KEYS = ["problem", "architecture", "mine", "team", "ai", "situation", "task", "action", "result", "users", "rps", "p99", "data", "measure", "hindsight"] as const;

export type StoryField = (typeof STORY_FIELDS)[number];

export function emptyData(stack: StackItem[] = []): DossierData {
  return { v: 1, stack, story: {}, answers: {} };
}

// Đọc document từ API: chịu được trường thiếu hay lạ (bản cũ, sửa tay), luôn trả đủ ba phần.
export function normalizeData(raw: unknown): DossierData {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const stack = Array.isArray(value.stack)
    ? value.stack.filter((item): item is StackItem => Boolean(item && typeof item === "object" && typeof (item as StackItem).id === "string")).map((item) => (item.ver ? { id: item.id, ver: String(item.ver) } : { id: item.id }))
    : [];
  const story: DossierData["story"] = {};
  if (value.story && typeof value.story === "object") {
    for (const key of STORY_KEYS) {
      const text = (value.story as Record<string, unknown>)[key];
      if (typeof text === "string") story[key] = text;
    }
  }
  const answers: Record<string, Answer> = {};
  if (value.answers && typeof value.answers === "object") {
    for (const [key, answer] of Object.entries(value.answers as Record<string, unknown>)) if (answer === "ok" || answer === "no") answers[key] = answer;
  }
  return { v: 1, stack, story, answers };
}

export function isFieldFilled(data: DossierData, field: StoryField) {
  return field.boxes.some((box) => (data.story[box as StoryKey] ?? "").trim().length > 0);
}

export function storyFilled(data: DossierData) {
  return STORY_FIELDS.filter((field) => isFieldFilled(data, field)).length;
}

// "ShopFlow: API đặt hàng" → "ShopFlow": tên ngắn để mở đầu bản nói.
export function shortName(title: string) {
  return title.split(/\s[:–-]\s|:\s/)[0].trim();
}
