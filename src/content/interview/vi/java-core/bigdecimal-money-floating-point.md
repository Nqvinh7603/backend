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

`double` lưu ở hệ nhị phân, mà 0.1 không viết chính xác được ở hệ này. Tiền thì dùng `BigDecimal` tạo từ chuỗi.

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
3. So bằng `compareTo`: `equals` coi `2.0` khác `2.00`.

## 1. Sai số của `double` khi cộng 0.1

Cộng 0.1 mười lần bằng `double` sẽ được `0.9999999999999999`. Ở hệ 2, 0.1 là một dãy lặp vô hạn, máy phải cắt bớt nên con số cất trong RAM đã lệch từ đầu.

```java
0.1 + 0.2;          // 0.30000000000000004
0.1 + 0.2 == 0.3;   // false
```

Lệch nhỏ vậy vẫn mất tiền khi làm tròn. `1.005 * 100` ra `100.49999999999999`, nên `Math.round` trả 100, trong khi 100,5 làm tròn phải là 101.

## 2. Chia `BigDecimal` cần scale và `RoundingMode`

Chia 100.000 đồng cho 3 người thì không hết, nên phải nói rõ giữ mấy chữ số và làm tròn kiểu nào. Bỏ trống thì `BigDecimal` ném lỗi chứ không tự đoán.

```java
new BigDecimal(0.1);    // 0.1000000000000000055... (mang theo sai số)
new BigDecimal("0.1");  // 0.1 chính xác
total.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP); // OK
total.divide(BigDecimal.valueOf(3)); // ArithmeticException nếu chia không hết
```

Làm tròn tới đồng thì mỗi người 33.333, cộng lại mới được 99.999. Đồng còn thiếu dồn vào người cuối để tổng khớp.

Cũng nhớ gán lại kết quả: `total.add(x)` trả object mới, còn `total` giữ nguyên.

## 3. So sánh `BigDecimal` bằng `compareTo`

`equals` coi `2.0` và `2.00` là khác nhau, vì nó so cả số chữ số sau dấu phẩy (scale). Một số tiền đọc từ cột `NUMERIC(12,2)` ra `2.00`, đem `equals` với `2.0` trong code là `false`. So tiền thì viết `a.compareTo(b) == 0`.

Cột trong database cũng phải là `DECIMAL`/`NUMERIC`. Dùng `FLOAT` thì sai số quay lại.

## Câu hỏi nối tiếp

- **Có cách nào khác `BigDecimal`?** Lưu `long` theo đơn vị nhỏ nhất (xu, đồng), cộng trừ nhanh, nhưng tính phần trăm phải tự lo làm tròn.
- **`BigDecimal.valueOf(0.1)` thì sao?** Ra đúng `0.1`, vì nó đi qua `Double.toString`.
- **Bẫy:** Đổi sang `BigDecimal` rồi mà vẫn viết `new BigDecimal(0.1)` thì sai số của `double` đi theo vào luôn.
