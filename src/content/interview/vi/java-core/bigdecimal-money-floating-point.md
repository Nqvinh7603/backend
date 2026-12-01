---
title: "Vì sao 0.1 + 0.2 != 0.3 và không dùng double để tính tiền? Dùng BigDecimal thế nào cho đúng?"
level: mid
access: free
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
---

## Trả lời ngắn

`double` lưu ở hệ nhị phân, mà **0.1 không viết chính xác được ở hệ 2**, nên `0.1 + 0.2` ra `0.30000000000000004`. Tiền dùng **`BigDecimal` tạo từ `String`** với scale và `RoundingMode` rõ ràng, hoặc **`long` theo đơn vị nhỏ nhất**.

```mermaid
flowchart TD
  A["0.1 + 0.2 bằng double"] -->|"0.1 lặp vô hạn ở hệ 2"| B["0.30000000000000004"]
  M["Cần tính tiền"] --> D["BigDecimal từ String"]
  M --> E["long theo cent, đồng"]
  D -->|"divide kèm scale, RoundingMode"| F["So bằng compareTo"]
```

**3 ý phải nói:**

1. **0.1 không biểu diễn chính xác ở hệ 2** (IEEE 754): sai số nhỏ, nhưng cộng dồn hàng triệu giao dịch là lệch tiền thật.
2. Tạo bằng **`new BigDecimal("0.1")`** hoặc `valueOf`, không dùng constructor `double`; `divide` luôn kèm **scale và `RoundingMode`**.
3. So bằng **`compareTo`** (`equals` tính cả scale: `2.0` khác `2.00`); cột DB dùng **`NUMERIC`/`DECIMAL`**, không `FLOAT`.

## 1. Vì sao `0.1 + 0.2 != 0.3`?

`double` theo chuẩn **IEEE 754** (số thực dấu phẩy động nhị phân). 0.1 ở hệ 2 là số lặp vô hạn, nên bị làm tròn ngay khi lưu.

```java
System.out.println(0.1 + 0.2);         // 0.30000000000000004
System.out.println(0.1 + 0.2 == 0.3);  // false
```

Sai số mỗi lần rất nhỏ, nhưng cộng dồn qua hàng triệu giao dịch là lệch tiền thật.

## 2. Tạo `BigDecimal` thế nào cho đúng?

```java
new BigDecimal(0.1);       // 0.1000000000000000055511151231257827... (mang theo sai số)
new BigDecimal("0.1");     // 0.1 chính xác
BigDecimal.valueOf(0.1);   // 0.1 (đi qua Double.toString)
```

Không dùng constructor nhận `double`.

## 3. Tính toán và làm tròn ra sao?

```java
BigDecimal price = new BigDecimal("19.99");
BigDecimal total = price.multiply(BigDecimal.valueOf(3))
                        .setScale(2, RoundingMode.HALF_UP);       // 59.97
total.divide(BigDecimal.valueOf(7), 2, RoundingMode.HALF_EVEN);   // có scale: OK
total.divide(BigDecimal.valueOf(7));  // ArithmeticException (thập phân vô hạn)
```

- **`divide`**: luôn truyền scale và `RoundingMode`.
- **Bất biến** (immutable): `total.add(x)` không đổi `total`, phải gán lại kết quả.
- **`HALF_EVEN`** (banker's rounding, làm tròn về số chẵn): giảm lệch khi cộng dồn nhiều lần.

## 4. So sánh hai `BigDecimal` thế nào?

| Cách | `2.0` vs `2.00` | Ghi chú |
|---|---|---|
| `equals` | `false` | tính cả scale |
| `compareTo` | `0` (bằng) | chỉ so giá trị |
| `HashMap`/`HashSet` key | hai key khác nhau | dùng `equals`/`hashCode` |
| `TreeMap` key | một key | dùng `compareTo` |

So tiền bằng `compareTo`. Làm key thì chuẩn hoá trước bằng `stripTrailingZeros()` hoặc `setScale` cố định.

## Câu hỏi nối tiếp

- **Buộc phải dùng số thực (đo lường, khoa học) thì so thế nào?** So với sai số: `Math.abs(a - b) < 1e-9`, không dùng `==`.
- **Chia tiền thành nhiều phần (trả góp, chia bill)?** Phần dư dồn vào phần cuối để tổng khớp.
- **Đa tiền tệ?** Lưu kèm mã tiền tệ và số chữ số thập phân theo ISO 4217 (VND 0, USD 2); cân nhắc Money API (JSR 354).
- **Bẫy:** "`new BigDecimal(0.1)` là đủ chính xác." Constructor `double` mang nguyên sai số nhị phân vào.

::::deep[Quy tắc làm tròn, kiểu cột DB, BigInteger mod]
- Làm tròn ở một chỗ thống nhất theo nghiệp vụ: từng dòng hay tổng hoá đơn, chọn một và ghi vào quy định.
- Cột DB: `NUMERIC(19,4)`/`DECIMAL` giữ chính xác; `FLOAT`/`DOUBLE` có cùng vấn đề với `double` trong Java.
- `BigInteger.remainder` có thể âm theo dấu số bị chia; `mod` luôn không âm (và yêu cầu số chia dương).
::::
