// "Java cơ bản: biến và kiểu" → "Biến và kiểu": mục lục đã nằm trong chương, bỏ tiền tố series cho gọn.
export function shortTitle(title: string) {
  const short = title.replace(/^[^:]+:\s*/, "");
  return short.charAt(0).toLocaleUpperCase() + short.slice(1);
}
