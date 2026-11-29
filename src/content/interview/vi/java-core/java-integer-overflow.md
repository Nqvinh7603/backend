---
title: "Tràn số nguyên trong Java xảy ra thế nào, có ném exception không? Phòng tránh ra sao?"
level: mid
access: pro
order: 280
subtopic: types-operators
tags: [overflow, numbers]
posts: [hello-world-va-ba-loai-loi-java, bien-va-kieu-du-lieu-java]
related: [java-type-casting-widening-narrowing, java-arithmetic-operators-pitfalls, bigdecimal-money-floating-point]
---

## Trả lời ngắn

**Không có exception**: `int`/`long` tràn thì **âm thầm quay vòng** theo bù hai (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`). Bẫy kinh điển: nhân hai `int` rồi mới gán vào `long`. Phòng tránh: chọn `long` từ đầu, **ép một toán hạng sang `long` trước khi nhân**, hoặc dùng **`Math.addExact`/`multiplyExact`** để ném `ArithmeticException` khi tràn.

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

## Tóm tắt

- Tràn `int`/`long` không ném lỗi, chỉ quay vòng.
- Gán vào `long` chưa đủ; phải ép toán hạng trước khi tính.
- `Math.*Exact` biến tràn thành exception.
- `Math.abs(Integer.MIN_VALUE)` vẫn âm.
- ID và bộ đếm lâu năm dùng `long`/`BIGINT`.

## Câu hỏi nối tiếp

- **`double` tràn thì sao?** Không quay vòng mà thành `Infinity`; số lớn cần chính xác thì dùng `BigInteger`/`BigDecimal`.
- **Giám sát thế nào?** Alert khi sequence vượt 70% dải; kể một sự cố thật như ID hết dải `int` hoặc bộ đếm âm.
- **Bẫy:** "Gán kết quả vào `long` là đủ." Phép tính vẫn chạy trên `int` nếu cả hai toán hạng là `int`.
