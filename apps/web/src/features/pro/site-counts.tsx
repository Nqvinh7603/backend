"use client";

import { createContext, useContext, type ReactNode } from "react";

// Số câu phỏng vấn Pro mở được (đếm lúc build ở layout: mọi câu đang đăng trừ câu chỉ có ở Pro Max), để bảng mời Pro
// ghi đúng "N đáp án" mà không ghi cứng.
const QuestionTotal = createContext<number | null>(null);

export function QuestionTotalProvider({ total, children }: { total?: number; children: ReactNode }) {
  return <QuestionTotal.Provider value={total ?? null}>{children}</QuestionTotal.Provider>;
}

export function useQuestionTotal() {
  return useContext(QuestionTotal);
}
