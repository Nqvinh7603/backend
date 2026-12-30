---
title: Tiền và ngày giờ
goal: Tính tiền không lệch một đồng, và dùng đúng kiểu cho ngày, tháng, thời điểm.
minutes: 17
---

Ngân hàng thu phí thẻ 1,5% trên 1.234.567 đồng. Bài Biến đã dặn đừng dùng `double` cho tiền, mà `long` thì không giữ được số 1,5. Java có kiểu `BigDecimal` cho việc này.

## Tính phí phần trăm bằng BigDecimal và RoundingMode

**`BigDecimal` là kiểu số thập phân chính xác. Khi chia, luôn ghi rõ cách làm tròn.**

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

`BigDecimal` là object nên bạn gọi `add`, `subtract`, `multiply`, `divide` thay cho `+ - * /`. Phí đúng là 18518,505. Hai tham số cuối của `divide` yêu cầu giữ 0 chữ số sau dấu phẩy và làm tròn lên khi phần lẻ từ 0,5 trở lên (`HALF_UP`).

Nếu bỏ hai tham số đó, phép chia hết vẫn chạy, còn phép chia không hết thì ném exception:

```java fails
void main() {
    IO.println(new BigDecimal("100000").divide(new BigDecimal("3")));
}
```

```output
java.lang.ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
```

100.000 chia 3 ra 33333,333… dài vô tận, không có kết quả chính xác để trả về.

Riêng tổng chi thì vẫn lưu bằng `long`, vì tiền Việt không có phần lẻ. Dùng `BigDecimal` khi có lãi suất, phần trăm hay đô la.

## Tạo BigDecimal từ chuỗi và so sánh bằng compareTo

**Tạo `BigDecimal` từ chuỗi để số không bị lệch, và so giá trị bằng `compareTo`, đừng dùng `equals`.**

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

`double` lưu số theo hệ nhị phân (chỉ có 0 và 1), 0,1 viết theo hệ đó dài vô tận nên chỉ giữ được số gần nhất. Ở dòng thứ hai, 0.1 đã lệch trước khi thành `BigDecimal`. Tạo từ chuỗi hoặc từ `long` thì chính xác.

`BigDecimal` lưu kèm số chữ số đứng sau dấu phẩy, gọi là scale, và `equals` so cả scale:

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

2.5 có scale 1, 2.50 có scale 2. `compareTo` chỉ so giá trị: 0 là bằng, số âm là nhỏ hơn, số dương là lớn hơn.

## Cộng tháng, so sánh và định dạng ngày với LocalDate

**`LocalDate` là kiểu ngày không kèm giờ, cộng tháng và so sánh được. Mỗi phép cộng trả về một ngày mới, bạn phải gán lại.**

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

| Viết | Nghĩa |
| --- | --- |
| `plusMonths(1)` | Cộng một tháng. Tháng 2 năm 2026 chỉ có 28 ngày nên ra 28/2 |
| `YearMonth` | Một tháng của một năm, hợp để lọc báo cáo tháng |
| `dd/MM/yyyy` | Mẫu in ngày kiểu Việt Nam. `MM` là tháng, `mm` là phút |
| `parse` | Đọc dạng năm-tháng-ngày. Ngày không có thật như `2026-02-30` thì ném `DateTimeParseException` |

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

Các kiểu ngày giờ và `BigDecimal` giống `String`: object đã tạo thì không thay đổi được (immutable).

## Lưu thời điểm bằng Instant và đổi múi giờ bằng ZoneId

**Lưu lúc một việc xảy ra bằng `Instant`. Muốn biết đó là ngày nào thì phải chọn múi giờ bằng `atZone`.**

Một đơn hàng tạo lúc 1 giờ 30 sáng ngày 27 ở Sài Gòn. Ở London lúc đó vẫn là ngày 26:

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

`Instant` đếm thời gian từ đầu năm 1970 theo UTC, giờ chuẩn quốc tế mà các múi giờ dựa vào. Trong chuỗi, `Z` nghĩa là UTC, `T` ngăn ngày với giờ.

`LocalDateTime` có ngày và giờ nhưng không cho biết múi giờ. Nó hợp với lịch hẹn "9 giờ sáng", không hợp để ghi lúc tạo đơn.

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
