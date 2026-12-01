---
title: "Ép kiểu ngầm định và tường minh khác nhau thế nào? Vì sao s = s + 1 lỗi còn s += 1 thì không?"
level: junior
access: free
order: 220
subtopic: types-operators
tags: [types, casting]
posts: [bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-integer-overflow, java-arithmetic-operators-pitfalls]
quiz:
  question: "`short s = 1;` rồi viết `s = s + 1;` và `s += 1;`. Dòng nào biên dịch được?"
  options:
    - "Cả hai, vì `1` vừa với kiểu `short`"
    - "Cả hai đều lỗi, vì không cộng `int` vào `short` được"
    - "Chỉ `s += 1`, vì `+=` có sẵn phép ép `(short)`"
    - "Chỉ `s = s + 1`, còn `s += 1` báo mất dữ liệu"
  answer: 2
  why: "Trong biểu thức, `byte`/`short`/`char` được nâng lên `int`, nên gán `int` về `short` phải ép tường minh. Compound assignment như `+=` tự chèn phép ép thu hẹp."
---

## Trả lời ngắn

**Ép ngầm định** (widening) đi từ kiểu hẹp sang rộng, compiler tự làm; **ép tường minh** (narrowing) phải viết `(int) x` và **có thể mất dữ liệu**. `s = s + 1` lỗi vì **`short` bị nâng lên `int`**, còn **`s += 1` có sẵn phép ép `(short)`**.

```mermaid
flowchart TD
  S["short s"] -->|"s + 1"| I["kết quả int"]
  I -->|"gán lại vào short"| E["lỗi biên dịch"]
  S -->|"s += 1"| C["ngầm (short)(s + 1)"]
  I -->|"widening tự động"| W["long, float, double"]
  W -->|"narrowing, ép tường minh"| X["có thể mất dữ liệu"]
```

**3 ý phải nói:**

1. **Widening** (hẹp → rộng) compiler tự làm; **narrowing** phải ép và **có thể mất dữ liệu**: `(byte) 130` → `-126`, `(int) 3.99` → `3`.
2. Trong biểu thức **`byte`/`short`/`char` nâng lên `int`**, nên `s = s + 1` lỗi; compound assignment **`s += 1` có phép ép ẩn**.
3. `int * int` vẫn là `int`, **tràn trước khi gán vào `long`**; widening sang `float`/`double` vẫn **mất chính xác** (số > 2^24, > 2^53).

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

## Câu hỏi nối tiếp

- **Thu hẹp an toàn thế nào?** `Math.toIntExact(longValue)` ném `ArithmeticException` thay vì sai âm thầm.
- **Làm tròn đúng?** `Math.round`, không phải ép `(int)`.
- **ID `long` gửi ra JSON cho JavaScript có sao không?** Mất chính xác sau 2^53; serialize thành chuỗi.
- **Bẫy:** "Compound assignment chỉ là cú pháp rút gọn." Nó có thêm phép ép ẩn, nên có thể che tràn số.
