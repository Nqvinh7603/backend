---
title: "Vì sao 0.1 + 0.2 != 0.3 và không dùng double để tính tiền? Dùng BigDecimal thế nào cho đúng?"
level: mid
access: pro
order: 290
subtopic: types-operators
tags: [bigdecimal, money, floating-point]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, hello-world-va-ba-loai-loi-java]
related: [java-integer-overflow, equals-hashcode-contract, java-wrapper-autoboxing-integer-cache]
quiz:
  question: "`new BigDecimal(\"2.0\").equals(new BigDecimal(\"2.00\"))` trả về gì?"
  options:
    - "`true`: `equals` của `BigDecimal` chỉ so giá trị số"
    - "`false`: `equals` so cả scale; so giá trị phải dùng `compareTo`"
    - "Ném `ArithmeticException` vì hai số khác scale nhau"
    - "Tuỳ `RoundingMode` mặc định của JVM"
  answer: 1
  why: "`BigDecimal.equals` coi `2.0` và `2.00` là khác nhau vì scale khác. So giá trị tiền phải dùng `compareTo(...) == 0`."
  wrong:
    - "`equals` so cả giá trị lẫn scale, nên `2.0` (scale 1) khác `2.00` (scale 2)."
    - "`equals` chỉ so sánh rồi trả `boolean`, không tính toán gì nên không có gì để ném."
    - "JVM không có `RoundingMode` mặc định, và `equals` không làm tròn gì cả."
---

## Trả lời ngắn

`double` lưu ở hệ nhị phân, mà **0.1 không viết chính xác được ở hệ này**, nên `0.1 + 0.2` ra `0.30000000000000004`. Tiền dùng **`BigDecimal` tạo từ chuỗi**.

```mermaid
flowchart TD
  A["0.1 + 0.2 bằng double"] -->|"0.1 lặp vô hạn ở hệ 2"| B["0.30000000000000004"]
  M["Cần tính tiền"] --> D["BigDecimal từ String"]
  M --> E["long theo cent, đồng"]
  D -->|"divide kèm scale, RoundingMode"| F["So bằng compareTo"]
```

**3 ý phải nói:**

1. Tạo bằng `new BigDecimal("0.1")`, không truyền `double`.
2. `divide` luôn kèm số chữ số và cách làm tròn.
3. So bằng **`compareTo`**: `equals` coi `2.0` khác `2.00`.

## 1. Vì sao `0.1 + 0.2 != 0.3`?

Giống viết 1/3 ra thập phân: 0,333… không hết, phải cắt nên lệch. Với máy tính, 0.1 cũng "không hết" như vậy.

```java
0.1 + 0.2;          // 0.30000000000000004
0.1 + 0.2 == 0.3;   // false
```

Lệch rất nhỏ, nhưng cộng hàng triệu giao dịch là lệch tiền thật.

## 2. Dùng `BigDecimal` thế nào cho đúng?

```java
new BigDecimal(0.1);    // 0.1000000000000000055... (mang theo sai số)
new BigDecimal("0.1");  // 0.1 chính xác
total.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP); // OK
total.divide(BigDecimal.valueOf(3)); // ArithmeticException nếu chia không hết
```

`BigDecimal` không đổi được (immutable): `total.add(x)` trả object mới, phải gán lại.

## 3. So sánh và lưu thế nào?

| Cách | `2.0` vs `2.00` |
|---|---|
| `equals` | khác nhau (so cả số chữ số sau dấu phẩy) |
| `compareTo` | bằng nhau (chỉ so giá trị) |

Cột database dùng `DECIMAL`/`NUMERIC`, không dùng `FLOAT`.

## Câu hỏi nối tiếp

- **Có cách nào khác `BigDecimal`?** Lưu `long` theo đơn vị nhỏ nhất (xu, đồng).
- **Chia bill 3 người lệch 1 đồng thì sao?** Dồn phần dư vào người cuối để tổng khớp.
- **Bẫy:** "`new BigDecimal(0.1)` là đủ." Truyền `double` vào là mang theo luôn sai số.
