// Khoá thẻ từ vựng trong kho tiến độ (lịch Leitner `cards`): "vocab-<term-slug>", chung hai ngôn ngữ.
// Khác tiền tố "kb-" của câu phỏng vấn, nên số câu phỏng vấn đến hạn (Hôm nay, Tiến độ) không đếm thẻ từ vựng.
export const VOCAB_CARD_PREFIX = "vocab-";

export function vocabCardId(termId: string) {
  return `${VOCAB_CARD_PREFIX}${termId}`;
}

export function isVocabCardId(id: string) {
  return id.startsWith(VOCAB_CARD_PREFIX);
}
