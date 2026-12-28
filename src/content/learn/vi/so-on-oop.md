---
title: "Sổ ôn: OOP, List, Map, xử lý lỗi"
goal: Nhắc lại cả chặng trong mười phút và tìm ra chỗ còn hổng.
minutes: 12
kind: sheet
---

Các bài của chặng này đều xoay quanh một việc: chương trình dài ra thì xếp dữ liệu và code thế nào để vẫn đọc được. Che cột phải lại, nhìn cột trái và tự nói thành lời. Vướng ở đâu thì mở đúng bài đó, không cần đọc lại từ đầu.

## Mỗi thứ một câu

| Thứ | Nhớ là |
| --- | --- |
| [Class, object](https://steelreed.com/learn/class-va-object/) | Class là bản mô tả, object là một món tạo ra theo bản đó. |
| [Constructor](https://steelreed.com/learn/constructor-va-this/) | Chạy lúc `new`, để object vừa sinh ra đã đủ dữ liệu. `this` là object mà đoạn code đang làm việc với nó. |
| [Tham chiếu](https://steelreed.com/learn/tham-chieu-va-null/) | Biến giữ chỉ dẫn tới object. Gán biến là chép chỉ dẫn, không chép object. |
| [Đóng gói](https://steelreed.com/learn/dong-goi/) | Trường để `private`, sửa qua hàm có kiểm tra, nên object không rơi vào trạng thái sai. |
| [static, final](https://steelreed.com/learn/static-va-final/) | `static` thuộc về class, `final` là chỉ gán một lần. |
| [record, enum](https://steelreed.com/learn/record-va-enum/) | `record` cho dữ liệu không đổi, `enum` cho tập giá trị cố định. |
| [Interface](https://steelreed.com/learn/interface-va-da-hinh/) | Kể ra những hàm phải có, còn viết ra sao thì tuỳ từng class. Nơi gọi không cần biết đó là class nào. |
| [Kế thừa](https://steelreed.com/learn/ke-thua/) | Dùng khi câu "con là một cha" đúng và sẽ còn đúng. Còn lại, giữ object kia làm một trường. |
| [Exception](https://steelreed.com/learn/exception/) | Hàm không làm được việc thì ném ra, nơi biết xử lý thì bắt. |
| [List](https://steelreed.com/learn/list/) | Có thứ tự, có chỉ số, tự dài ra. |
| [Map, Set](https://steelreed.com/learn/map-va-set/) | `Map` tra theo khoá, `Set` không giữ phần tử trùng. |
| [Generics](https://steelreed.com/learn/generics/) | `List<Expense>` để trình biên dịch chặn thứ không phải `Expense`. |
| [Lambda](https://steelreed.com/learn/lambda/) | Một đoạn hành vi đưa được cho hàm khác. |
| [Stream, Optional](https://steelreed.com/learn/stream-va-optional/) | Stream xử lý từng phần tử qua các bước. `Optional` nói rõ là có thể không có. |
| [Tiền, ngày giờ](https://steelreed.com/learn/tien-va-ngay-gio/) | `long` đếm số đồng, `BigDecimal` khi có phần lẻ. `LocalDate` cho ngày, `Instant` cho thời điểm. |
| [File](https://steelreed.com/learn/doc-ghi-file/) | Dữ liệu còn lại sau khi tắt chương trình. Mở thì phải đóng, `try (…)` đóng giúp bạn. |

## Nhìn code là nhớ

Đoạn này dùng gần hết những thứ trong bảng. Đoán hai dòng kết quả trước khi nhìn xuống, biết rằng in một map thì ra dạng `{khoá=giá trị}`.

```java run
enum Category {
    FOOD, TRANSPORT
}

record Expense(Category category, long amount) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("Số tiền phải lớn hơn 0");
        }
    }
}

void main() {
    List<Expense> expenses = new ArrayList<>();
    expenses.add(new Expense(Category.FOOD, 45_000));
    expenses.add(new Expense(Category.TRANSPORT, 90_000));
    expenses.add(new Expense(Category.FOOD, 30_000));

    Map<Category, Long> totals = new TreeMap<>();
    for (Expense expense : expenses) {
        totals.merge(expense.category(), expense.amount(), Long::sum);
    }
    IO.println(totals);

    try {
        expenses.add(new Expense(Category.FOOD, -5));
    } catch (IllegalArgumentException e) {
        IO.println("Không ghi: " + e.getMessage());
    }
}
```

```output
{FOOD=75000, TRANSPORT=90000}
Không ghi: Số tiền phải lớn hơn 0
```

## Dễ nhầm

| Viết | Chuyện xảy ra | Nên làm |
| --- | --- | --- |
| `b = a;` rồi sửa object qua `b` | Nhìn qua `a` cũng thấy đổi, vì chỉ có một object | Tạo object mới nếu cần hai bản riêng |
| `map.get("x")` với khoá không có | Nhận `null`, dùng tiếp thì `NullPointerException` | `getOrDefault`, hoặc kiểm tra trước |
| Xoá phần tử trong lúc `for` duyệt list | Thường ném `ConcurrentModificationException` | `removeIf` |
| Có `equals`, quên `hashCode` | Tra `HashMap` không thấy | Viết cả hai, hoặc dùng `record` |
| `catch (Exception e) { }` | Lỗi biến mất, không ai biết | Bắt đúng loại, xử lý hoặc ném tiếp |
| `double` cho tiền | Phần lẻ chỉ gần đúng, cộng nhiều thì lệch | `long` cho đồng, `BigDecimal` khi có số lẻ |

## Tự hỏi mình

::::deep[Vì sao để trường `private` mà không để mọi nơi sửa thẳng?]
Để mọi thay đổi đi qua hàm có kiểm tra. Khi số dư bị sai, bạn chỉ phải xem vài hàm trong class đó, không phải tìm khắp chương trình.
::::

::::deep[Hàm nhận tham số kiểu `List`, không phải `ArrayList`. Được lợi gì?]
Nơi gọi đưa loại list nào cũng được. Hàm chỉ cần những việc `List` hứa làm được, không cần biết bên trong là mảng hay thứ khác.
::::

::::deep[`HashMap` tìm một khoá trong một triệu khoá mà không xem hết, bằng cách nào?]
Nó tính `hashCode` của khoá để biết ngay phải mở giỏ nào, rồi dùng `equals` so với vài khoá trong giỏ đó.
::::

::::deep[Khi nào nên ném exception, khi nào nên trả về `Optional`?]
Không tìm thấy là chuyện bình thường thì trả `Optional`. Dữ liệu sai hoặc việc không thể làm tiếp thì ném exception.
::::

::::deep[Vì sao stream chưa có `toList()` hay `sum()` thì chưa chạy gì?]
Các bước như `filter`, `map` chỉ khai báo việc cần làm. Bước cuối cần kết quả thì các phần tử mới bắt đầu đi qua.
::::

::::deep[Kế thừa để dùng lại vài hàm có sẵn thì sai ở đâu?]
Class con nhận luôn mọi thứ của class cha, kể cả thứ không hợp, và hỏng theo khi class cha đổi. Giữ object kia làm một trường rồi gọi hàm của nó thì chỉ lấy đúng phần cần.
::::

## Đi tiếp khi nào

Bạn tự thêm được một lệnh mới vào Sổ chi tiêu, ví dụ `find pho`, và biết nên đặt code đó ở class nào. Chưa chắc chắn thì làm lại bài [Map và Set](https://steelreed.com/learn/map-va-set/) và [Exception](https://steelreed.com/learn/exception/) trước. Chặng Spring Boot dùng cả hai rất nhiều.
