// Một mẩu của câu mô tả bước: chữ thường, hoặc một mẩu code (tên biến, giá trị, đoạn lệnh) để vẽ bằng font code.
export type Part = string | { code: string };
export const code = (text: string): Part => ({ code: text });
export const plain = (parts: Part[]) => parts.map((part) => (typeof part === "string" ? part : part.code)).join("");
