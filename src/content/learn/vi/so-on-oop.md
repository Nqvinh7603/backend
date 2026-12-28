---
title: "Sổ ôn: OOP, List, Map, xử lý lỗi"
goal: Nhắc lại cả chặng trong mười phút và tìm ra chỗ còn hổng.
minutes: 12
kind: sheet
---

Các bài của chặng này đều dạy cách sắp xếp dữ liệu và code để chương trình dài ra mà vẫn dễ đọc. Che cột phải lại, nhìn cột trái và tự giải thích bằng lời. Chưa nhớ khái niệm nào thì mở lại đúng bài đó.

## Tóm tắt OOP, List, Map và exception, mỗi khái niệm một câu

| Khái niệm | Tóm tắt |
| --- | --- |
| [Class, object](https://steelreed.com/learn/class-va-object/) | Class mô tả dữ liệu và hàm, object là một thực thể tạo ra từ class. |
| [Constructor](https://steelreed.com/learn/constructor-va-this/) | Chạy khi gọi `new`, để object vừa tạo đã đủ dữ liệu. `this` là object mà đoạn code đang làm việc với nó. |
| [Tham chiếu](https://steelreed.com/learn/tham-chieu-va-null/) | Biến giữ tham chiếu, cho biết đó là object nào. Gán biến chỉ chép tham chiếu, không chép object. |
| [Đóng gói](https://steelreed.com/learn/dong-goi/) | Trường để `private` và chỉ sửa qua hàm có kiểm tra, nên object không chứa dữ liệu sai. |
| [static, final](https://steelreed.com/learn/static-va-final/) | `static` thuộc về class, mọi object dùng chung. `final` là chỉ gán một lần. |
| [record, enum](https://steelreed.com/learn/record-va-enum/) | `record` cho dữ liệu không đổi, `enum` cho tập giá trị cố định. |
| [Interface](https://steelreed.com/learn/interface-va-da-hinh/) | Liệt kê các hàm phải có, mỗi class tự viết nội dung. Nơi gọi không cần biết đang dùng class nào. |
| [Kế thừa](https://steelreed.com/learn/ke-thua/) | Dùng khi class con là một loại của class cha, như `Dog` là một `Animal`. Còn lại, giữ object kia làm một trường. |
| [Exception](https://steelreed.com/learn/exception/) | Hàm không làm được việc thì ném exception (`throw`), nơi biết xử lý thì bắt (`catch`). |
| [List](https://steelreed.com/learn/list/) | Có thứ tự, lấy phần tử theo chỉ số, tự dài ra khi thêm. |
| [Map, Set](https://steelreed.com/learn/map-va-set/) | `Map` tra giá trị theo khoá, `Set` không giữ phần tử trùng. |
| [Generics](https://steelreed.com/learn/generics/) | `List<Expense>` chỉ chứa `Expense`, thêm kiểu khác thì trình biên dịch báo lỗi. |
| [Lambda](https://steelreed.com/learn/lambda/) | Hàm viết gọn để truyền cho hàm khác, như `e -> e.amount() > 0`. |
| [Stream, Optional](https://steelreed.com/learn/stream-va-optional/) | Stream xử lý từng phần tử qua các bước như lọc, đổi, cộng. `Optional` cho biết kết quả có thể không có. |
| [Tiền, ngày giờ](https://steelreed.com/learn/tien-va-ngay-gio/) | `long` đếm số đồng, `BigDecimal` khi có phần lẻ. `LocalDate` cho ngày, `Instant` cho thời điểm. |
| [File](https://steelreed.com/learn/doc-ghi-file/) | Dữ liệu vẫn còn sau khi tắt chương trình. Mở file thì phải đóng, `try (…)` đóng giúp bạn. |

## Ví dụ dùng record, enum, TreeMap và exception

Đoạn này dùng nhiều khái niệm trong bảng cùng lúc. Đoán hai dòng kết quả trước khi nhìn xuống, biết rằng in một map thì ra dạng `{khoá=giá trị}`.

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

## Lỗi hay gặp với tham chiếu, Map, List và exception

| Viết | Kết quả | Nên làm |
| --- | --- | --- |
| `b = a;` rồi sửa object qua `b` | Nhìn qua `a` cũng thấy đổi, vì chỉ có một object | Tạo object mới nếu cần hai bản riêng |
| `map.get("x")` với khoá không có | Nhận `null`, dùng tiếp thì `NullPointerException` | `getOrDefault`, hoặc kiểm tra trước |
| Xoá phần tử trong lúc `for` duyệt list | Thường ném `ConcurrentModificationException` | `removeIf` |
| Có `equals`, quên `hashCode` | Tra `HashMap` không thấy | Viết cả hai, hoặc dùng `record` |
| `catch (Exception e) { }` | Lỗi bị bỏ qua, không để lại dấu vết nào | Bắt đúng loại, xử lý hoặc ném tiếp |
| `double` cho tiền | Phần lẻ chỉ gần đúng, cộng nhiều thì tổng bị lệch | `long` cho đồng, `BigDecimal` khi có số lẻ |

## Câu hỏi ôn tập về OOP, HashMap, Optional và stream

::::deep[Vì sao để trường `private` mà không để mọi nơi sửa thẳng?]
Để mọi thay đổi đi qua hàm có kiểm tra. Khi số dư bị sai, bạn chỉ phải xem vài hàm trong class đó, không phải tìm khắp chương trình.
::::

::::deep[Hàm nhận tham số kiểu `List`, không phải `ArrayList`. Được lợi gì?]
Nơi gọi đưa loại list nào cũng được. Hàm chỉ gọi những hàm có trong interface `List`, không cần biết bên trong lưu bằng mảng hay cách khác.
::::

::::deep[`HashMap` tìm một khoá trong một triệu khoá mà không xem hết, bằng cách nào?]
Nó chia khoá vào nhiều ngăn (bucket). `hashCode` cho biết khoá nằm ở ngăn nào, rồi nó dùng `equals` so với vài khoá trong ngăn đó.
::::

::::deep[Khi nào nên ném exception, khi nào nên trả về `Optional`?]
Không tìm thấy là chuyện bình thường thì trả `Optional`. Dữ liệu sai hoặc việc không thể làm tiếp thì ném exception.
::::

::::deep[Vì sao stream chưa có `toList()` hay `sum()` thì chưa chạy gì?]
Các bước như `filter`, `map` chỉ khai báo việc cần làm. Khi gọi bước cuối như `toList()`, stream mới bắt đầu xử lý các phần tử.
::::

::::deep[Kế thừa để dùng lại vài hàm có sẵn thì sai ở đâu?]
Class con nhận luôn các hàm và trường của class cha, kể cả phần không phù hợp, và có thể chạy sai khi class cha thay đổi. Giữ object kia làm một trường rồi gọi hàm của nó thì chỉ lấy đúng phần cần.
::::

## Thêm một lệnh vào Sổ chi tiêu trước khi sang chặng sau

Đi tiếp khi bạn tự thêm được một lệnh mới vào Sổ chi tiêu, ví dụ `find pho`, và biết nên đặt code đó ở class nào. Chưa chắc chắn thì làm lại bài [Map và Set](https://steelreed.com/learn/map-va-set/) và [Exception](https://steelreed.com/learn/exception/) trước. Chặng Spring Boot dùng cả hai rất nhiều.
