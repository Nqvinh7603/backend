---
title: "Ép kiểu ngầm định và tường minh khác nhau thế nào? Vì sao s = s + 1 lỗi còn s += 1 thì không?"
level: junior
access: pro
order: 220
subtopic: types-operators
tier: extended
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
  wrong:
    - "`s + 1` có kiểu `int` vì `short` bị nâng lên `int`; gán `int` về `short` mà không ép là lỗi biên dịch."
    - "Cộng thì được, kết quả là `int`. Chỉ `s = s + 1` lỗi ở bước gán; `s += 1` tự ép về `short`."
    - "Ngược lại: `s = s + 1` mới báo mất dữ liệu vì gán `int` vào `short`, còn `s += 1` tự ép kiểu."
---

## Trả lời ngắn

Đổi từ kiểu nhỏ sang lớn (**widening**) thì tự động; từ lớn sang nhỏ (**narrowing**) phải ép `(int) x` và **có thể mất dữ liệu**.

```mermaid
flowchart TD
  S["short s"] -->|"s + 1"| I["kết quả int"]
  I -->|"gán lại vào short"| E["lỗi biên dịch"]
  S -->|"s += 1"| C["ngầm (short)(s + 1)"]
  I -->|"widening tự động"| W["long, float, double"]
  W -->|"narrowing, ép tường minh"| X["có thể mất dữ liệu"]
```

**3 ý phải nói:**

1. `(byte) 130` ra `-126`, `(int) 3.99` ra `3`.
2. `short + 1` thành `int`, nên `s = s + 1` lỗi.
3. `s += 1` tự ép ngầm nên biên dịch được.

## 1. Vì sao `s = s + 1` lỗi còn `s += 1` thì không?

Khi tính toán, `byte`, `short`, `char` luôn được nâng lên `int`, giống đổ cốc nước nhỏ vào bình lớn rồi không đổ ngược lại được.

```java
short s = 1;
s = s + 1;   // lỗi: int không tự gán về short
s += 1;      // OK, như s = (short)(s + 1)
```

## 2. Ép thu hẹp mất dữ liệu thế nào?

Bị cắt bớt, không làm tròn và không báo lỗi.

```java
byte b = (byte) 130;   // -126 (chỉ giữ 8 bit thấp)
int i = (int) 3.99;    // 3 (bỏ phần lẻ)
long r = 100_000 * 100_000; // vẫn tràn: nhân int trước khi gán
```

## 3. Đổi kiểu an toàn thế nào?

- Làm tròn đúng: `Math.round(x)`, không phải `(int) x`.
- Muốn báo lỗi khi vượt: `Math.toIntExact(longValue)`.
- Nhân số lớn: ép trước khi nhân, `(long) a * b`.

## Câu hỏi nối tiếp

- **`int` sang `double` có mất gì không?** Không với `int`; nhưng `long` rất lớn sang `double` có thể mất chính xác.
- **`char` cộng số ra gì?** Ra `int`: `'a' + 1` bằng `98`.
- **Bẫy:** "`+=` chỉ là viết tắt." Nó có phép ép ẩn nên có thể giấu lỗi tràn số.
