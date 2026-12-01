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
---

## Trả lời ngắn

**Không có exception**: `int`/`long` tràn thì **âm thầm quay vòng** theo bù hai. Bẫy kinh điển là nhân hai `int` rồi mới gán vào `long`; phòng bằng **ép sang `long` trước khi nhân** hoặc **`Math.multiplyExact`**.

```mermaid
flowchart TD
  A["n * (n + 1) / 2 với int"] -->|"vượt Integer.MAX_VALUE"| B["Quay vòng thành số âm"]
  B -->|"gán vào long"| C["Vẫn sai: -363189984"]
  D["(long) n * (n + 1) / 2"] --> E["Đúng: 500000500000"]
  F["Math.multiplyExact"] -->|"khi tràn"| G["ArithmeticException"]
```

**3 ý phải nói:**

1. Tràn `int`/`long` **không ném lỗi**, chỉ **quay vòng**: `Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`.
2. Gán vào `long` chưa đủ: **ép toán hạng trước khi nhân** `(long) a * b`; chỗ tràn là lỗi nghiệp vụ thì dùng **`Math.*Exact`**.
3. Hay tràn ở **thời gian tính bằng ms, tiền, `(low + high) / 2`, ID tự tăng**; `Math.abs(Integer.MIN_VALUE)` vẫn âm, ID lâu năm dùng `long`/`BIGINT`.

## 1. Tràn số trông thế nào?

```java
int n = 1_000_000;
long wrong = n * (n + 1) / 2;          // -363189984 (nhân int tràn rồi mới gán)
long right = (long) n * (n + 1) / 2;   // 500000500000
Integer.MAX_VALUE + 1;                 // -2147483648
```

## 2. Vì sao Java cho quay vòng?

CPU cộng nhị phân 32 bit và **bỏ bit nhớ** tràn ra ngoài. Java chọn ngữ nghĩa này để nhanh và nhất quán trên mọi nền tảng. Khác C, nơi tràn số có dấu là undefined behavior (hành vi không xác định).

## 3. Phòng tránh thế nào?

```java
Math.multiplyExact((long) n, n + 1L);   // ném nếu vượt long
Math.toIntExact(3_000_000_000L);        // ArithmeticException
Math.abs(Integer.MIN_VALUE);            // vẫn là -2147483648!
```

- **Chọn `long`** cho tiền theo đơn vị nhỏ nhất, bộ đếm, ID.
- **Ép trước khi nhân**: `(long) a * b`, không phải `(long) (a * b)`.
- **`*Exact`** ở chỗ tràn là lỗi nghiệp vụ.
- **Hằng thời gian**: dùng `Duration`/`TimeUnit` thay vì tự nhân.

## 4. Production hay tràn ở đâu?

- **Thời gian**: `days * 24 * 60 * 60 * 1000` với `int` tràn khi `days` khoảng 25.
- **Tiền**: đơn vị nhỏ nhất (VND, cent) nhân số lượng lớn.
- **Binary search**: `(low + high) / 2`.
- **Hash âm**: `Math.abs(hash) % n` vẫn âm với `MIN_VALUE`; dùng `Math.floorMod`.
- **ID `int` tự tăng** hết 2,1 tỉ: bảng log, event lâu năm nên dùng `BIGINT`/`long` từ đầu.

## Câu hỏi nối tiếp

- **`double` tràn thì sao?** Không quay vòng mà thành `Infinity`; số lớn cần chính xác thì dùng `BigInteger`/`BigDecimal`.
- **Giám sát thế nào?** Alert khi sequence vượt 70% dải; kể một sự cố thật như ID hết dải `int` hoặc bộ đếm âm.
- **Bẫy:** "Gán kết quả vào `long` là đủ." Phép tính vẫn chạy trên `int` nếu cả hai toán hạng là `int`.
