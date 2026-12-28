---
title: Generics
goal: Viết một class hay một hàm dùng được cho nhiều kiểu mà vẫn được kiểm tra kiểu.
minutes: 13
---

Bạn viết class `Box` để giữ một ghi chú, trường bên trong kiểu `String`. Hôm sau cần một hộp giữ số tiền, bạn chép class ra và đổi `String` thành `Integer`. Hôm sau nữa là hộp giữ ngày. Ba class giống nhau từng dòng, khác đúng một chữ, và khi tìm ra lỗi thì phải sửa cả ba.

## Hộp nhận mọi thứ

Class nào rốt cuộc cũng kế thừa `Object`, nên một trường kiểu `Object` chứa được bất kỳ object nào. Vậy chỉ cần một class `Box`:

```java fails
class Box {
    Object value;
}

void main() {
    Box amount = new Box();
    amount.value = "45000";
    Integer number = (Integer) amount.value;
    IO.println(number + 5000);
}
```

```output
java.lang.ClassCastException: class java.lang.String cannot be cast to class java.lang.Integer
```

Chỗ hỏng là `(Integer)`. Đó là phép ép kiểu (cast), bạn cam đoan với trình biên dịch rằng trong hộp là một `Integer`. Máy tin bạn. Tới lúc chạy mới lòi ra trong hộp là chuỗi `"45000"`. Nếu dòng bỏ vào và dòng lấy ra nằm ở hai file khác nhau thì lỗi này tìm khá mệt.

## Chừa trống chỗ ghi kiểu

Xưởng làm thùng không làm riêng thùng sách với thùng chén. Họ làm một mẫu, có ô nhãn để trống, ai mua thì tự ghi. Java có đúng thứ đó, tên là generics (kiểu tổng quát):

```java run
class Box<T> {
    private T value;

    void put(T newValue) {
        value = newValue;
    }

    T get() {
        return value;
    }
}

<T> T last(List<T> items) {
    return items.get(items.size() - 1);
}

void main() {
    Box<String> note = new Box<>();
    note.put("Phở bò");
    Box<Integer> amount = new Box<>();
    amount.put(45000);

    int total = amount.get() + 5000;
    IO.println(note.get() + ": " + total);
    IO.println(last(List.of("Phở", "Xăng", "Sách")));
}
```

```output
Phở bò: 50000
Sách
```

`T` trong `class Box<T>` là ô nhãn để trống. Bên trong class, bạn dùng nó như một kiểu bình thường. Viết `Box<Integer>` là điền `Integer` vào nhãn, từ đó `get()` trả về `Integer` và không phải ép kiểu nữa. Còn `T` chỉ là cái tên mọi người quen dùng, lấy từ chữ "type".

Một hàm lẻ cũng có thể có nhãn riêng, như `last`. Trong `<T> T last(List<T> items)`, chữ `<T>` đứng đầu báo rằng hàm này có một chỗ trống, chữ `T` kế tiếp là kiểu trả về.

`List<Expense>` bạn dùng mấy bài nay chính là một cái thùng đã ghi nhãn. Bỏ nhầm đồ là bị nhắc ngay lúc biên dịch:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

Lỗi y như ví dụ đầu, khác ở chỗ nó hiện ra trước khi ai kịp chạy chương trình. Đổi dữ liệu cho đúng kiểu là xong: `amounts.add(Integer.parseInt("45000"))`.

## Nhãn bị bóc trước khi chạy

Người đọc nhãn là trình biên dịch. Lúc chương trình chạy, nhãn không còn nữa:

```java trace
class Box<T> {
    T value;
}

void main() {
    Box<String> note = new Box<>();
    note.value = "Phở bò";
    Box<Integer> amount = new Box<>();
    amount.value = 45000;
    IO.println(note.getClass() == amount.getClass());
}
```

```output
true
```

`getClass()` hỏi một object xem nó thuộc class nào, và hai hộp cùng trả lời `Box`. Sau khi kiểm tra mọi chỗ dùng, trình biên dịch xoá `T`, thay bằng `Object`, rồi tự chèn phép ép kiểu vào nơi bạn gọi `get()`. Việc này tên là xoá kiểu (type erasure). Nói cách khác, bên dưới vẫn là cái hộp `Object` lúc đầu, chỉ là lời cam đoan giờ do máy viết, sau khi đã soát hết những gì bỏ vào.

Làm vậy hơi vòng vèo, và có lý do: generics tới Java 5 mới có, còn code viết từ trước đó phải chạy chung được với code mới.

Nó cũng để lại một giới hạn bạn sẽ đụng:

```java fails
void main() {
    List<int> amounts = new ArrayList<>();
}
```

```output
error: unexpected type
required: reference
found:    int
```

`T` bị thay bằng `Object`, mà `int` là kiểu nguyên thuỷ, không phải object. Dùng `Integer` thay cho `int`, `Long` thay cho `long`.

Cũng vì phải chiều code cũ mà `List amounts = new ArrayList();`, không có nhãn, vẫn biên dịch được. Lúc đó Java thôi kiểm tra và bạn quay về cái hộp nhận mọi thứ. Thấy mình viết thiếu `< >` thì điền vào.

## Tự làm

Có sẵn một class chỉ nhớ được ghi chú. Bạn biến nó thành class dùng được cho cả ghi chú lẫn số tiền, không chép ra class thứ hai.

## Tự kiểm tra

::::deep[Lỗi lúc biên dịch tốt hơn lỗi lúc chạy ở điểm nào?]
Bạn thấy nó ngay khi đang viết. Lỗi lúc chạy chỉ hiện khi có người đi đúng vào nhánh đó, có thể là khách hàng, nhiều tháng sau.
::::

::::deep[`Box<String>` và `Box<Integer>` là hai class khác nhau phải không?]
Không. Lúc chạy chỉ có một class `Box`. Hai cách viết đó chỉ khác nhau trong mắt trình biên dịch.
::::

::::deep[Trong `<T> T last(List<T> items)`, vì sao cần chữ `<T>` đứng đầu?]
Nó báo rằng `T` là chỗ trống của riêng hàm này. Thiếu nó, Java đi tìm một class tên là `T` và báo `cannot find symbol`.
::::

## Khi phỏng vấn hỏi

:::interview[Generics để làm gì?]{level=junior}
**Để viết code dùng chung cho nhiều kiểu mà vẫn được trình biên dịch kiểm tra kiểu.**

Không có nó, bạn phải dùng `Object` và tự ép kiểu, sai thì tới lúc chạy mới biết. Kiểm tra xong, trình biên dịch xoá tham số kiểu, nên lúc chạy `List<String>` và `List<Integer>` cùng một class. Vì vậy cũng không có `List<int>`.
:::
