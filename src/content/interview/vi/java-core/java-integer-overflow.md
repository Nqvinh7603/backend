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

Vượt giới hạn thì số nguyên quay vòng, ra số sai mà không báo lỗi. Ép `long` trước khi nhân, hoặc dùng `Math.multiplyExact`.

```mermaid
flowchart TD
  A["n * (n + 1) / 2 với int"] -->|"vượt Integer.MAX_VALUE"| B["Quay vòng thành số âm"]
  B -->|"gán vào long"| C["Vẫn sai: -363189984"]
  D["(long) n * (n + 1) / 2"] --> E["Đúng: 500000500000"]
  F["Math.multiplyExact"] -->|"khi tràn"| G["ArithmeticException"]
```

**3 ý phải nói:**

1. `Integer.MAX_VALUE + 1` ra số âm nhỏ nhất.
2. Viết `(long) a * b`, đừng viết `(long) (a * b)`.
3. Tiền, thời gian ms, ID lâu năm dùng `long`.

## 1. Vì sao `int * int` tràn trước khi gán vào `long`

100.000 × 100.000 đúng ra là 10 tỉ, mà `int` chỉ chứa tới khoảng 2,1 tỉ. Java nhân hai `int` trong 32 bit, bỏ phần thừa, rồi mới gán số còn lại vào `long`. Tới lúc đó biến nhận rộng bao nhiêu cũng muộn rồi.

```java
int a = 100_000, b = 100_000;
long wrong = a * b;          // 1410065408
long right = (long) a * b;   // 10000000000
Integer.MAX_VALUE + 1;       // -2147483648
```

Để ý `wrong` là số dương. Tràn không phải lúc nào cũng ra số âm, nên nhìn lướt log rất dễ bỏ qua.

## 2. Dùng `Math.multiplyExact` để ném lỗi khi tràn

Biết chắc kết quả vừa `long` thì ép một vế sang `long` là đủ. Còn chỗ nào thà dừng hơn là chạy tiếp với số sai, như tính tiền, thì gọi các method `Exact`:

```java
Math.multiplyExact(a, b);         // ném ArithmeticException khi tràn
Math.toIntExact(3_000_000_000L);  // ném lỗi thay vì ra số sai
```

Với thời gian, `Duration.ofDays(30).toMillis()` trả sẵn `long`, khỏi tự nhân `days * 24 * 60 * 60 * 1000`.

## 3. Ba lỗi tràn số hay gặp trên production

- Mili giây cất trong `int`: quá khoảng 25 ngày là tràn.
- Tìm kiếm nhị phân viết `(low + high) / 2`: mảng rất lớn thì tổng tràn, đổi thành `low + (high - low) / 2`.
- Cột ID kiểu `INT` tự tăng: hết số ở 2,1 tỉ, bảng log nên dùng `BIGINT` từ đầu.

## Câu hỏi nối tiếp

- **`double` tràn thì sao?** Thành `Infinity`. Cần chính xác thì dùng `BigInteger`, `BigDecimal`.
- **`Math.abs(Integer.MIN_VALUE)` ra gì?** Vẫn ra số âm đó, vì `int` không có số dương tương ứng.
- **Bẫy:** `(long) (a * b)` trông như đã ép kiểu, nhưng phép nhân trong ngoặc tràn trước rồi, cast chỉ mang số sai sang `long`.
