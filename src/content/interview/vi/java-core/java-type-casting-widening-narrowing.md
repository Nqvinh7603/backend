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

Đổi từ kiểu nhỏ sang kiểu lớn (widening) thì Java tự làm. Từ lớn sang nhỏ (narrowing) phải ép `(int) x`, có thể mất dữ liệu.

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

## 1. `short + int` ra `int`, nên `s = s + 1` không biên dịch

`javac` báo `possible lossy conversion from int to short` ngay ở dòng gán. Lý do là khi tính toán, `byte`, `short` và `char` luôn được nâng lên `int` trước, nên `s + 1` có kiểu `int` dù giá trị chỉ là 2.

```java
short s = 1;
s = s + 1;   // lỗi: int không tự gán về short
s += 1;      // OK, như s = (short)(s + 1)
```

Các toán tử gán gộp như `+=`, `-=`, `*=` có sẵn phép ép về kiểu của biến bên trái.

## 2. Ép thu hẹp cắt bit và phần lẻ, không báo lỗi

Số 130 trong `int` có 8 bit thấp là `1000 0010`. `byte` chỉ giữ 8 bit đó và đọc bit đầu là dấu âm, thành 130 − 256 = −126.

```java
byte b = (byte) 130;   // -126 (chỉ giữ 8 bit thấp)
int i = (int) 3.99;    // 3 (bỏ phần lẻ)
long r = 100_000 * 100_000; // vẫn tràn: nhân int trước khi gán
```

Dòng cuối không có phép ép nào mà vẫn sai: hai vế là `int` nên kết quả tràn trước, sau đó mới đổi sang `long`.

## 3. `Math.toIntExact` và `Math.round` thay cho phép ép trần

- Đổi `long` sang `int` mà muốn báo lỗi khi vượt: `Math.toIntExact(x)` ném `ArithmeticException`.
- Làm tròn số thực: `Math.round(3.99)` ra `4`.
- Nhân số lớn: ép một vế trước khi nhân, `(long) a * b`.

## Câu hỏi nối tiếp

- **Widening có bao giờ mất dữ liệu không?** Có thể mất độ chính xác khi đổi `int` sang `float`, hoặc `long` sang `float`, `double`. `int` sang `double` thì luôn đúng.
- **`char` cộng số ra gì?** Ra `int`: `'a' + 1` bằng `98`.
- **Bẫy:** `+=` có phép ép ẩn nên giấu được lỗi tràn số. `short` đang là 32767 mà `+= 1` thì thành −32768, không có cảnh báo nào.
