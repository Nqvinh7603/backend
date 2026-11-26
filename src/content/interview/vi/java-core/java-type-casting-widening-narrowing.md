---
title: "Ép kiểu ngầm định và tường minh khác nhau thế nào? Vì sao s = s + 1 lỗi còn s += 1 thì không?"
level: junior
access: free
order: 40
tags: [types, casting]
posts: [bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-integer-overflow, java-arithmetic-operators-pitfalls]
---

## Trả lời ngắn

Ép ngầm định (widening) đi từ kiểu hẹp sang rộng như `int` → `long` → `double`, compiler tự làm vì không mất độ lớn. Ép tường minh (narrowing) đi từ rộng sang hẹp, phải viết `(int) x` và có thể mất dữ liệu. Trong biểu thức số học, `byte`, `short`, `char` luôn được nâng lên `int`, nên `s + 1` là `int` và không gán lại vào `short` được; còn `s += 1` ngầm chứa phép ép `(short)`.

## Giải thích sâu

```java
short s = 1;
// s = s + 1;        // lỗi: possible lossy conversion from int to short
s += 1;              // OK, tương đương s = (short)(s + 1)

char c = 'a';
int code = c + 1;    // 98: char được nâng lên int
c += 1;              // 'b'

int big = 130;
byte b = (byte) big;           // -126: chỉ giữ 8 bit thấp
int i = (int) 3.99;            // 3: cắt phần thập phân, không làm tròn
long l = (long) 1e20;          // Long.MAX_VALUE: double lớn bị kẹp
float f = 16_777_217;          // 1.6777216E7: widening nhưng vẫn mất độ chính xác
```

Quy tắc nâng kiểu (binary numeric promotion): nếu một vế là `double` thì cả hai thành `double`, rồi `float`, rồi `long`, còn lại là `int`. Vì vậy `int * int` vẫn là `int` và có thể tràn trước khi gán vào `long`.

Hai loại mất dữ liệu cần phân biệt:
- Mất độ lớn khi thu hẹp số nguyên: bit cao bị cắt, có thể đổi dấu.
- Mất độ chính xác khi `int`/`long` → `float`/`double`: dù là widening, số lớn hơn 2^24 (float) hay 2^53 (double) không còn chính xác.

## Mẹo trả lời / Câu hỏi nối tiếp

- Cần thu hẹp an toàn thì dùng `Math.toIntExact(longValue)`: ném `ArithmeticException` thay vì âm thầm sai.
- Làm tròn đúng thì dùng `Math.round`, không phải ép `(int)`.
- Ý Senior: ID kiểu `long` gửi ra JSON cho JavaScript sẽ mất chính xác sau 2^53, nên serialize thành chuỗi.
- **Hiểu lầm thường gặp:** "Compound assignment chỉ là cú pháp rút gọn". Nó có thêm phép ép kiểu ẩn, nên có thể che giấu tràn số.
