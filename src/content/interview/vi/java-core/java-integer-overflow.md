---
title: "Tràn số nguyên trong Java xảy ra thế nào, có ném exception không? Phòng tránh ra sao?"
level: mid
access: pro
order: 280
subtopic: types-operators
tags: [overflow, numbers]
posts: [hello-world-va-ba-loai-loi-java, bien-va-kieu-du-lieu-java]
related: [java-type-casting-widening-narrowing, java-arithmetic-operators-pitfalls, bigdecimal-money-floating-point]
quiz:
  question: "`int a = 100_000, b = 100_000; long r = a * b;` thì `r` bằng bao nhiêu?"
  options:
    - "`10000000000`, vì kết quả được gán vào `long`"
    - "Ném `ArithmeticException` vì phép nhân bị tràn số"
    - "`1410065408`: `a * b` tính bằng `int`, tràn rồi mới mở rộng"
    - "Lỗi biên dịch vì có thể mất dữ liệu"
  answer: 2
  why: "Phép nhân `int * int` tràn và quay vòng trước khi gán, không có exception. Ép trước khi nhân `(long) a * b`, hoặc dùng `Math.multiplyExact` nếu tràn là lỗi."
  wrong:
    - "Kiểu của biến nhận không đổi cách tính: `int * int` ra `int`, tràn xong mới được mở rộng thành `long`."
    - "Phép toán số nguyên tràn thì lặng lẽ quay vòng; muốn có exception phải dùng `Math.multiplyExact`."
    - "Gán `int` vào `long` là widening, luôn hợp lệ; compiler không biết giá trị đã tràn."
---

## Trả lời ngắn

Số nguyên vượt giới hạn **không báo lỗi** mà **quay vòng** thành số âm. Phòng: **ép `long` trước khi nhân** hoặc **`Math.multiplyExact`**.

```mermaid
flowchart TD
  A["n * (n + 1) / 2 với int"] -->|"vượt Integer.MAX_VALUE"| B["Quay vòng thành số âm"]
  B -->|"gán vào long"| C["Vẫn sai: -363189984"]
  D["(long) n * (n + 1) / 2"] --> E["Đúng: 500000500000"]
  F["Math.multiplyExact"] -->|"khi tràn"| G["ArithmeticException"]
```

**3 ý phải nói:**

1. `Integer.MAX_VALUE + 1` ra số âm nhỏ nhất.
2. Viết `(long) a * b`, không phải `(long) (a * b)`.
3. Tiền, thời gian ms, ID lâu năm dùng `long`.

## 1. Tràn số trông thế nào?

Giống đồng hồ quá 12 giờ quay về 1. Phép nhân chạy trên `int` và tràn trước, gán vào `long` sau đó vẫn sai.

```java
int a = 100_000, b = 100_000;
long wrong = a * b;          // 1410065408
long right = (long) a * b;   // 10000000000
Integer.MAX_VALUE + 1;       // -2147483648
```

## 2. Phòng tránh thế nào?

```java
Math.multiplyExact(a, b);         // ném ArithmeticException khi tràn
Math.toIntExact(3_000_000_000L);  // ném lỗi thay vì ra số sai
```

- Chọn `long` cho tiền (đơn vị nhỏ nhất), counter, ID.
- Thời gian dùng `Duration` thay vì tự nhân `days * 24 * 60 * 60 * 1000`.

## 3. Production hay tràn ở đâu?

- Thời gian tính bằng ms với `int`: tràn khi khoảng 25 ngày.
- Tìm kiếm nhị phân: `(low + high) / 2`.
- Cột ID `int` tự tăng hết 2,1 tỉ: bảng log nên dùng `BIGINT` từ đầu.

## Câu hỏi nối tiếp

- **`double` tràn thì sao?** Thành `Infinity`; cần chính xác dùng `BigInteger`, `BigDecimal`.
- **`Math.abs(Integer.MIN_VALUE)` ra gì?** Vẫn là số âm, vì không có số dương tương ứng.
- **Bẫy:** "Gán kết quả vào `long` là đủ." Phép tính vẫn chạy trên `int` nếu hai số đều là `int`.
