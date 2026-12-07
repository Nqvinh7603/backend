"use client";

import { api, ApiError } from "@/features/api/client";
import { normalizeData, type Dossier, type DossierData, type DossierList } from "./document";
import type { ProjectStrings } from "./strings";

// /api/me/projects: hồ sơ riêng của người đang đăng nhập (id của người khác = 404).
const P = "/me/projects";

type RawDossier = Omit<Dossier, "data"> & { data: unknown };
const parse = (raw: RawDossier): Dossier => ({ ...raw, data: normalizeData(raw.data) });

export const projectsApi = {
  list: () => api<DossierList>(P),
  get: (id: number) => api<RawDossier>(`${P}/${id}`).then(parse),
  create: (title: string, data: DossierData, pitchWords: number) => api<RawDossier>(P, { method: "POST", body: { title, data, pitchWords } }).then(parse),
  save: (id: number, baseVersion: number, title: string, data: DossierData, pitchWords: number) =>
    api<{ version: number; updatedAt: string }>(`${P}/${id}`, { method: "PUT", body: { baseVersion, title, data, pitchWords } }),
  remove: (id: number) => api<void>(`${P}/${id}`, { method: "DELETE" }),
};

export function errorText(error: unknown, t: ProjectStrings): string {
  if (error instanceof ApiError) {
    if (error.code === "dossier_limit") return t.errors.limit;
    if (error.code === "dossier_readonly") return t.errors.readOnly;
    if (error.code === "payload_too_large") return t.errors.tooLarge;
    if (error.code === "invalid_dossier" || error.code === "invalid_input") return t.errors.invalid;
    if (error.status === 404) return t.notFound;
  }
  return t.errors.generic;
}
