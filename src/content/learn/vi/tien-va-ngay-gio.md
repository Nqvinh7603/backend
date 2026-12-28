---
title: Tiền và ngày giờ
goal: Tính tiền không lệch một đồng, và dùng đúng kiểu cho ngày, tháng, thời điểm.
minutes: 17
---

Bài Biến đã dặn đừng dùng `double` cho tiền. Vậy phí 1,5% thì tính bằng gì? Còn ngày chi mà lưu thành chuỗi `"31/1/2026"` thì làm sao biết một tháng sau là ngày nào? Java có sẵn kiểu cho cả hai việc.

## Nói dễ hiểu

**Tiền.** Tiền Việt dùng tới đồng là đủ, nên `long` đếm số đồng là lựa chọn tốt: chính xác, nhanh, gọn. Khi có phần lẻ thật, như lãi suất hay đô la, dùng **`BigDecimal`**, kiểu số thập phân chính xác.

**Ngày giờ.** Mỗi câu hỏi có một kiểu riêng:

| Kiểu | Trả lời câu hỏi | Ví dụ |
| --- | --- | --- |
| `LocalDate` | Ngày nào trên lịch? | Ngày chi tiền, ngày sinh |
| `YearMonth` | Tháng nào của năm nào? | Báo cáo tháng |
| `LocalDateTime` | Lịch và đồng hồ treo tường chỉ gì? | Lịch hẹn 9 giờ sáng |
| `Instant` | Thời điểm nào, giống nhau trên cả thế giới? | Lúc đơn hàng được tạo |

## Viết thử

```java run
void main() {
    long total = 1234567;
    BigDecimal percent = new BigDecimal("1.5");
    BigDecimal fee = new BigDecimal(total)
            .multiply(percent)
            .divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
    IO.println("Phí: " + fee);

    LocalDate paid = LocalDate.of(2026, 1, 31);
    IO.println(paid.plusMonths(1));
    IO.println(YearMonth.from(paid).equals(YearMonth.parse("2026-01")));
    DateTimeFormatter format = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    IO.println(paid.format(format));
    IO.println(LocalDate.parse("2026-12-27").isAfter(paid));
}
```

```output
Phí: 18519
2026-02-28
true
31/01/2026
true
```

- `BigDecimal` là object nên không dùng được `+ - * /`. Bạn gọi `add`, `subtract`, `multiply`, `divide`.
- `divide(số chia, 0, RoundingMode.HALF_UP)` giữ 0 chữ số lẻ, từ nửa trở lên thì làm tròn lên. Phí đúng là 18518,505, thành 18519.
- `LocalDate.of(2026, 1, 31)` tạo một ngày. Các kiểu ngày giờ không dùng `new`.
- `YearMonth.from(paid)` lấy tháng và năm của một ngày.
- `plusMonths(1)` biết tháng 2 năm 2026 chỉ có 28 ngày.
- `LocalDate.parse` đọc dạng `năm-tháng-ngày`. Ngày không có thật như `2026-02-30` làm nó ném `DateTimeParseException`.
- `isAfter(paid)` hỏi ngày này có sau ngày `paid` không.
- `DateTimeFormatter` giữ mẫu để in ngày. Trong mẫu `dd/MM/yyyy`, `MM` viết hoa là tháng. `mm` viết thường là phút.

## Bên trong máy

`double` giữ số bằng các bit, và 0.1 viết theo bit thì dài vô tận. Máy chỉ giữ được số gần nhất. `BigDecimal` cho bạn thấy con số thật sự nằm trong máy:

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

`BigDecimal` tránh được vì nó giữ hai số nguyên: các chữ số, và **scale**, tức số chữ số sau dấu phẩy. `0.1` là số 1 với scale 1. Số nguyên thì viết bằng bit lúc nào cũng chính xác. Dòng thứ hai đi qua `double` nên đã lệch từ trước. Vì vậy số có phần lẻ thì luôn tạo `BigDecimal` từ **chuỗi**. Tạo từ `long`, như `new BigDecimal(total)` ở trên, vẫn chính xác.

`Instant` thì đếm thời gian từ một mốc chung, đầu năm 1970 theo giờ UTC (giờ gốc của thế giới). Nó không mang múi giờ. Phải chọn nơi đang đứng bằng `atZone` thì mới ra ngày. Trong chuỗi dưới đây, `T` ngăn ngày với giờ, `Z` nghĩa là giờ UTC:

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

Cùng một thời điểm mà hai nơi ghi hai ngày khác nhau. Việc "đã xảy ra lúc nào" thì lưu `Instant`. `LocalDateTime` không nói múi giờ, nên hai người ở hai nước đọc ra hai thời điểm khác nhau.

## Chỗ hay sai

**So `BigDecimal` bằng `equals`.**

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

`equals` so cả scale, mà scale ở đây là 1 và 2. Hỏi "có cùng giá trị không" thì dùng `compareTo`: ra 0 là bằng, số âm là nhỏ hơn, số dương là lớn hơn.

**Quên nhận kết quả.** `BigDecimal` và các kiểu ngày giờ không bao giờ tự đổi, giống `String`:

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

**Chia mà không nói cách làm tròn.**

```java fails
void main() {
    IO.println(new BigDecimal("100000").divide(new BigDecimal("3")));
}
```

```output
java.lang.ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
```

100.000 chia 3 dài vô tận, nên không có kết quả chính xác để trả về. Hãy ghi rõ số chữ số lẻ và cách làm tròn.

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
