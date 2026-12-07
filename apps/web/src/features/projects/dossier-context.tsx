"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/features/api/client";
import { projectsApi } from "./api";
import { createAutosave, type SaveState } from "./autosave";
import type { Dossier, DossierData } from "./document";
import { assemblePitch } from "./pitch";

// Một hồ sơ đang mở: nạp một lần ở layout của /me/projects/<id>/ nên hai tab (Kể dự án, Câu sẽ bị hỏi) dùng chung bản
// đang sửa; mọi thay đổi đi qua update() rồi tự lưu (autosave.ts).

type Loaded = { status: "ready"; dossier: Dossier } | { status: "loading" } | { status: "missing" } | { status: "error" };

type DossierContextValue = {
  dossier: Dossier;
  data: DossierData;
  title: string;
  readOnly: boolean;
  saveState: SaveState;
  update: (mutate: (data: DossierData) => DossierData) => void;
  setTitle: (title: string) => void;
  reload: () => Promise<void>;
  flush: () => Promise<void>;
};

const Context = createContext<DossierContextValue | null>(null);

export function useDossier() {
  const value = useContext(Context);
  if (!value) throw new Error("useDossier outside DossierProvider");
  return value;
}

export function useDossierLoader(id: number) {
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const fetchDossier = useCallback(
    () =>
      projectsApi.get(id).then(
        (dossier): Loaded => ({ status: "ready", dossier }),
        (error): Loaded => ({ status: error instanceof ApiError && error.status === 404 ? "missing" : "error" }),
      ),
    [id],
  );
  // Nạp khi mở hồ sơ (dữ liệu riêng, chỉ có ở trình duyệt); load() để tải lại (sau 409 hay lỗi mạng).
  useEffect(() => {
    let isCurrent = true;
    fetchDossier().then((next) => {
      if (isCurrent) setLoaded(next);
    });
    return () => {
      isCurrent = false;
    };
  }, [fetchDossier]);
  const load = useCallback(async () => setLoaded(await fetchDossier()), [fetchDossier]);
  return { loaded, load };
}

export function DossierProvider({ initial, onReload, children }: { initial: Dossier; onReload: () => Promise<void>; children: ReactNode }) {
  const [data, setData] = useState(initial.data);
  const [title, setTitleState] = useState(initial.title);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [readOnly, setReadOnly] = useState(initial.readOnly);
  const latest = useRef({ data: initial.data, title: initial.title });

  const autosave = useMemo(
    () =>
      createAutosave<{ data: DossierData; title: string }>({
        version: initial.version,
        save: (base, value) => projectsApi.save(initial.id, base, value.title, value.data, assemblePitch(value.data, value.title).words),
        onState: (state) => {
          setSaveState(state);
          if (state === "readonly") setReadOnly(true);
        },
        statusOf: (error) => (error instanceof ApiError ? error.status : undefined),
      }),
    [initial.id, initial.version],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void autosave.flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      // Rời hồ sơ (hay React chạy lại effect ở chế độ dev): lưu ngay phần đang chờ, không dừng bộ tự lưu.
      void autosave.flush();
    };
  }, [autosave]);

  const update = useCallback(
    (mutate: (current: DossierData) => DossierData) => {
      if (readOnly) return;
      const next = mutate(latest.current.data);
      latest.current = { ...latest.current, data: next };
      setData(next);
      autosave.edit(latest.current);
    },
    [autosave, readOnly],
  );

  const setTitle = useCallback(
    (value: string) => {
      if (readOnly) return;
      latest.current = { ...latest.current, title: value };
      setTitleState(value);
      if (value.trim()) autosave.edit(latest.current);
    },
    [autosave, readOnly],
  );

  const value = useMemo<DossierContextValue>(
    () => ({ dossier: initial, data, title, readOnly, saveState, update, setTitle, reload: onReload, flush: () => autosave.flush() }),
    [initial, data, title, readOnly, saveState, update, setTitle, onReload, autosave],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
