---
title: "Vì sao 0.1 + 0.2 != 0.3 và không dùng double để tính tiền? Dùng BigDecimal thế nào cho đúng?"
level: mid
access: free
order: 230
tags: [bigdecimal, money, floating-point]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, hello-world-va-ba-loai-loi-java]
related: [java-integer-overflow, equals-hashcode-contract, java-wrapper-autoboxing-integer-cache]
---

## Trả lời ngắn

`double` lưu số theo nhị phân IEEE 754, và 0,1 không biểu diễn chính xác ở hệ 2 (giống 1/3 ở hệ 10), nên `0.1 + 0.2` ra `0.30000000000000004`. Sai số nhỏ cộng dồn qua hàng triệu giao dịch là lệch tiền. Tiền dùng `BigDecimal` khởi tạo từ `String` hoặc `BigDecimal.valueOf`, đặt scale và `RoundingMode` rõ ràng, so sánh bằng `compareTo`; hoặc lưu số nguyên theo đơn vị nhỏ nhất (`long` cent, VND).

## Giải thích sâu

```java
new BigDecimal(0.1);              // 0.1000000000000000055511151231257827...
new BigDecimal("0.1");            // 0.1 chính xác
BigDecimal.valueOf(0.1);          // 0.1 (qua Double.toString)

BigDecimal price = new BigDecimal("19.99");
BigDecimal total = price.multiply(BigDecimal.valueOf(3))
                        .setScale(2, RoundingMode.HALF_UP);          // 59.97
BigDecimal share = total.divide(BigDecimal.valueOf(7), 2, RoundingMode.HALF_EVEN);
// total.divide(BigDecimal.valueOf(7)) -> ArithmeticException: số thập phân vô hạn

new BigDecimal("2.0").equals(new BigDecimal("2.00"));    // false: khác scale
new BigDecimal("2.0").compareTo(new BigDecimal("2.00")); // 0
```

Quy tắc khi làm việc với tiền:
- Không bao giờ so hai `double` bằng `==`; nếu buộc dùng số thực (đo lường, khoa học) thì so với sai số `Math.abs(a - b) < 1e-9`.
- `divide` luôn truyền scale và `RoundingMode`, nếu không có thể ném exception.
- Làm tròn ở một chỗ thống nhất theo nghiệp vụ (từng dòng hay tổng hoá đơn), `HALF_EVEN` (banker's rounding) giảm thiên lệch khi cộng dồn.
- Chia tiền thành nhiều phần (trả góp, chia bill): phần dư dồn vào phần cuối để tổng khớp.
- DB dùng `NUMERIC(19,4)`/`DECIMAL`, không dùng `FLOAT`.

### BigDecimal làm key HashMap

`equals`/`hashCode` tính cả scale, nên `2.0` và `2.00` là hai key khác nhau trong `HashMap`/`HashSet`, trong khi `TreeMap` (dùng `compareTo`) coi là một. Chuẩn hoá trước bằng `stripTrailingZeros()` hoặc `setScale` cố định.

## Mẹo trả lời / Câu hỏi nối tiếp

- `BigDecimal` bất biến: `total.add(x)` không đổi `total`, phải gán lại kết quả.
- `BigInteger.remainder` có thể âm theo dấu số bị chia, `mod` luôn không âm (và yêu cầu số chia dương).
- Ý Senior: đa tiền tệ cần lưu kèm mã tiền tệ và số chữ số thập phân theo ISO 4217 (VND 0, USD 2), cân nhắc thư viện Money (JSR 354).
- **Hiểu lầm thường gặp:** "`new BigDecimal(0.1)` là đủ chính xác". Constructor `double` mang theo nguyên sai số nhị phân.
