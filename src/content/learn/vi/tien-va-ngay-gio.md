---
title: Tiền và ngày giờ
goal: Tính tiền không lệch một đồng, và dùng đúng kiểu cho ngày, tháng, thời điểm.
minutes: 17
---

Ngân hàng thu phí thẻ 1,5% trên 1.234.567 đồng. Bài Biến đã dặn đừng dùng `double` cho tiền, mà `long` chỉ chứa số nguyên nên không giữ được số 1,5. Java có kiểu `BigDecimal` cho việc này.

## Tính phí phần trăm bằng BigDecimal và RoundingMode

```java run
void main() {
    long total = 1234567;
    BigDecimal percent = new BigDecimal("1.5");
    BigDecimal fee = new BigDecimal(total)
            .multiply(percent)
            .divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
    IO.println("Phí: " + fee);
}
```

```output
Phí: 18519
```

`BigDecimal` là kiểu số thập phân chính xác. Nó là object nên không dùng được `+ - * /`, bạn gọi `add`, `subtract`, `multiply`, `divide`. Phí đúng là 18518,505. Hai tham số cuối của `divide` yêu cầu giữ 0 chữ số sau dấu phẩy và làm tròn lên khi phần lẻ từ 0,5 trở lên (`HALF_UP`), nên ra 18519.

Nếu bỏ hai tham số đó, phép chia hết vẫn chạy, còn phép chia không hết thì ném exception:

```java fails
void main() {
    IO.println(new BigDecimal("100000").divide(new BigDecimal("3")));
}
```

```output
java.lang.ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
```

100.000 chia 3 ra 33333,333… dài vô tận, không có kết quả chính xác để trả về. Khi chia, luôn ghi rõ cách làm tròn.

Riêng tổng chi thì vẫn lưu bằng `long`, vì tiền Việt không có phần lẻ. Dùng `BigDecimal` khi có lãi suất, phần trăm hay đô la.

## Tạo BigDecimal từ chuỗi và so sánh bằng compareTo

Ví dụ này cho thấy vì sao viết `"1.5"` trong ngoặc kép, không đưa thẳng `double` vào:

```java run
void main() {
    IO.println(0.1 + 0.2);
    IO.println(new BigDecimal(0.1));
    IO.println(new BigDecimal("0.1").add(new BigDecimal("0.2")));
}
```

```output
0.30000000000000004
0.1000000000000000055511151231257827021181583404541015625
0.3
```

`double` lưu số theo hệ nhị phân (chỉ có 0 và 1), và 0,1 viết theo hệ đó thì dài vô tận, giống 1/3 trong hệ mười. `double` chỉ giữ số gần nhất. Ở dòng thứ hai, 0.1 là một `double` nên đã lệch trước khi thành `BigDecimal`. Tạo từ chuỗi thì không lệch, vì `BigDecimal` lưu đúng các chữ số bạn viết, kèm số chữ số đứng sau dấu phẩy, gọi là scale. Tạo từ `long` như `new BigDecimal(total)` cũng chính xác.

Vì `equals` so cả scale nên hai số bằng nhau vẫn có thể bị coi là khác:

```java run
void main() {
    BigDecimal a = new BigDecimal("2.5");
    BigDecimal b = new BigDecimal("2.50");
    IO.println(a.equals(b));
    IO.println(a.compareTo(b) == 0);
}
```

```output
false
true
```

2.5 có scale 1, 2.50 có scale 2, `equals` coi là khác. Muốn so giá trị thì dùng `compareTo`: 0 là bằng, số âm là nhỏ hơn, số dương là lớn hơn.

## Cộng tháng, so sánh và định dạng ngày với LocalDate

Nếu lưu ngày chi thành chuỗi `"31/1/2026"` thì Java không cộng thêm một tháng được. `LocalDate`, kiểu ngày không kèm giờ, thì cộng được:

```java run
void main() {
    LocalDate paid = LocalDate.of(2026, 1, 31);
    IO.println(paid.plusMonths(1));
    IO.println(YearMonth.from(paid).equals(YearMonth.parse("2026-01")));
    DateTimeFormatter format = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    IO.println(paid.format(format));
    IO.println(LocalDate.parse("2026-12-27").isAfter(paid));
}
```

```output
2026-02-28
true
31/01/2026
true
```

`plusMonths` biết tháng 2 năm 2026 chỉ có 28 ngày nên trả về 28/2. `YearMonth` là một tháng của một năm, hợp để lọc báo cáo tháng. In ra theo kiểu Việt Nam thì đưa mẫu `dd/MM/yyyy`, nhớ `MM` viết hoa là tháng, `mm` viết thường là phút. `LocalDate.parse` đọc dạng năm-tháng-ngày, gặp ngày không có thật như `2026-02-30` thì ném `DateTimeParseException`.

Dời ngày hẹn trả tiền thêm một tuần. Lần gọi `plusDays` đầu không làm ngày hẹn đổi:

```java run
void main() {
    LocalDate due = LocalDate.of(2026, 12, 27);
    due.plusDays(7);
    IO.println(due);
    due = due.plusDays(7);
    IO.println(due);
}
```

```output
2026-12-27
2027-01-03
```

Các kiểu ngày giờ và `BigDecimal` giống `String`: object đã tạo thì không thay đổi được (immutable). `plusDays` trả về một ngày mới, bạn phải gán kết quả đó vào biến.

## Lưu thời điểm bằng Instant và đổi múi giờ bằng ZoneId

Một đơn hàng tạo lúc 1 giờ 30 sáng ngày 27 ở Sài Gòn. Ở London lúc đó vẫn là ngày 26. Muốn ghi lúc một việc xảy ra để ở nước nào đọc cũng hiểu là cùng một thời điểm, dùng `Instant`:

```java run
void main() {
    Instant createdAt = Instant.parse("2026-12-26T18:30:00Z");
    IO.println(createdAt.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate());
    IO.println(createdAt.atZone(ZoneId.of("Europe/London")).toLocalDate());
}
```

```output
2026-12-27
2026-12-26
```

`Instant` đếm thời gian từ đầu năm 1970 theo UTC, giờ chuẩn quốc tế mà các múi giờ dựa vào, và không kèm múi giờ nào. Chữ `Z` trong chuỗi nghĩa là UTC, `T` ngăn ngày với giờ. Muốn biết đó là ngày nào, bạn phải chọn múi giờ bằng `atZone`.

Còn một kiểu nữa là `LocalDateTime`, có ngày và giờ nhưng không cho biết ở múi giờ nào. Nó hợp với lịch hẹn "9 giờ sáng", không hợp để ghi lúc tạo đơn.

## Tự làm

Tính tổng chi của một tháng rồi tính phí thẻ theo phần trăm. Bạn dùng `YearMonth` để chọn đúng tháng và `BigDecimal` để tính phí.

## Tự kiểm tra

::::deep[Chia 500.000 đồng cho 3 người bằng `long` thì sao cho khỏi mất tiền?]
`500000 / 3` ra 166666, còn dư `500000 % 3` là 2 đồng. Bạn phải quyết định ai trả 2 đồng đó, nếu không tổng ba phần không khớp hoá đơn.
::::

::::deep[Vì sao lọc báo cáo tháng bằng `getMonthValue() == 12` là chưa đủ?]
Tháng 12 của mọi năm đều khớp. `YearMonth` so cả năm lẫn tháng.
::::

::::deep[Vì sao không lưu ngày bằng chuỗi `"31/12/2026"`?]
Chuỗi so theo từng ký tự, nên `"31/01/2026"` bị coi là sau `"01/12/2026"`. Chuỗi cũng nhận cả ngày không có thật.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn lưu và tính tiền bằng kiểu gì trong Java?]{level=junior}
**Không dùng `double`. Tiền không có phần lẻ thì dùng `long`, có phần lẻ thì dùng `BigDecimal` tạo từ chuỗi.**

`double` lưu theo hệ nhị phân nên 0.1 chỉ là số gần đúng, cộng nhiều lần thì lệch. Với `BigDecimal`, khi chia phải nói rõ cách làm tròn, và so giá trị bằng `compareTo`.
:::
