"use client";

import { createContext, useContext, type ReactNode } from "react";

// Số câu phỏng vấn đang đăng (đếm lúc build ở layout), để bảng mời Pro ghi đúng "toàn bộ N câu" mà không ghi cứng.
const QuestionTotal = createContext<number | null>(null);

export function QuestionTotalProvider({ total, children }: { total?: number; children: ReactNode }) {
  return <QuestionTotal.Provider value={total ?? null}>{children}</QuestionTotal.Provider>;
}

export function useQuestionTotal() {
  return useContext(QuestionTotal);
}
