// Hỏi kết quả dày lúc đầu (bài thường xong trong 2–5 giây), thưa dần tới 1,5 giây một lần.
export function pollDelay(attempt: number) {
  return Math.min(400 + attempt * 150, 1500);
}
