---
title: "Ép kiểu ngầm định và tường minh khác nhau thế nào? Vì sao s = s + 1 lỗi còn s += 1 thì không?"
level: junior
access: free
order: 220
subtopic: types-operators
tags: [types, casting]
posts: [bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-integer-overflow, java-arithmetic-operators-pitfalls]
---

## Trả lời ngắn

**Ép ngầm định** (widening, nới rộng) đi từ kiểu hẹp sang rộng (`int` → `long` → `double`), compiler tự làm. **Ép tường minh** (narrowing, thu hẹp) đi từ rộng sang hẹp, phải viết `(int) x` và **có thể mất dữ liệu**. Trong biểu thức, **`byte`, `short`, `char` luôn được nâng lên `int`**, nên `s + 1` là `int`; còn **`s += 1` ngầm chứa phép ép `(short)`**.

## 1. Vì sao `s = s + 1` lỗi còn `s += 1` thì không?

```java
short s = 1;
s = s + 1;     // lỗi: possible lossy conversion from int to short
s += 1;        // OK, tương đương s = (short)(s + 1)

char c = 'a';
int code = c + 1;   // 98 (char được nâng lên int)
c += 1;             // 'b'
```

## 2. Quy tắc nâng kiểu trong biểu thức?

**Binary numeric promotion** (nâng kiểu hai vế), xét lần lượt:
1. Một vế là `double` → cả hai thành `double`.
2. Không thì một vế `float` → `float`.
3. Không thì một vế `long` → `long`.
4. Còn lại → `int`.

Vì vậy `int * int` vẫn là `int` và có thể tràn trước khi gán vào `long`.

## 3. Ép thu hẹp mất dữ liệu thế nào?

```java
byte b = (byte) 130;         // -126 (chỉ giữ 8 bit thấp)
int i = (int) 3.99;          // 3 (cắt phần thập phân, không làm tròn)
long l = (long) 1e20;        // Long.MAX_VALUE (double lớn bị kẹp)
float f = 16_777_217;        // 1.6777216E7 (widening mà vẫn mất chính xác)
```

## 4. Có mấy kiểu mất dữ liệu?

| Kiểu mất | Khi nào | Ví dụ |
|---|---|---|
| Mất độ lớn | thu hẹp số nguyên: bit cao bị cắt, có thể đổi dấu | `(byte) 130` → `-126` |
| Mất phần lẻ | số thực → số nguyên | `(int) 3.99` → `3` |
| Mất độ chính xác | `int`/`long` → `float`/`double`, dù là widening | số > 2^24 (float), > 2^53 (double) |

## Tóm tắt

- Widening tự động; narrowing phải ép và có thể mất dữ liệu.
- `byte`/`short`/`char` trong biểu thức thành `int`.
- Compound assignment (`+=`) có phép ép ẩn.
- Widening sang số thực vẫn có thể mất chính xác.

## Câu hỏi nối tiếp

- **Thu hẹp an toàn thế nào?** `Math.toIntExact(longValue)` ném `ArithmeticException` thay vì sai âm thầm.
- **Làm tròn đúng?** `Math.round`, không phải ép `(int)`.
- **ID `long` gửi ra JSON cho JavaScript có sao không?** Mất chính xác sau 2^53; serialize thành chuỗi.
- **Bẫy:** "Compound assignment chỉ là cú pháp rút gọn." Nó có thêm phép ép ẩn, nên có thể che tràn số.
