---
title: Generics
goal: Viết một class hay một hàm dùng được cho nhiều kiểu mà vẫn được kiểm tra kiểu.
minutes: 13
---

Bạn viết class `Box` giữ một ghi chú kiểu `String`. Hôm sau cần hộp giữ số tiền, rồi hộp giữ ngày. Ba class giống hệt nhau, chỉ khác một chữ chỉ kiểu.

## Nói dễ hiểu

**Generics** (kiểu tổng quát) cho phép chừa trống kiểu dữ liệu lúc viết class hoặc hàm, tới lúc dùng mới điền vào.

Giống như một mẫu thùng có ô nhãn để trống. Xưởng chỉ làm một mẫu. Ai mua thì ghi lên nhãn "sách" hoặc "chén". Có nhãn rồi, bỏ nhầm đồ là bị nhắc ngay. `List<String>` chính là một chiếc thùng đã ghi nhãn.

## Viết thử

Trước hết, thử làm mà không có generics. Mọi class đều kế thừa `Object`, nên biến kiểu `Object` chứa được object bất kỳ:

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

`(Integer)` là **ép kiểu**: bạn cam đoan với trình biên dịch rằng bên trong là `Integer`. Lời cam đoan sai, và tới lúc chạy mới lộ ra. Giờ viết lại bằng generics:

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

- `class Box<T>`: `T` là chỗ trống cho một kiểu. Trong class, dùng `T` như một kiểu bình thường.
- `Box<Integer>`: điền `Integer` vào chỗ trống. `get()` giờ trả về `Integer`, không cần ép kiểu.
- `new Box<>()`: cặp `<>` để trống vì Java suy ra được từ vế trái.
- `<T> T last(…)`: hàm cũng có chỗ trống riêng. Chữ `<T>` đứng trước khai báo chỗ trống, chữ `T` sau là kiểu trả về.

`T` chỉ là tên theo thói quen, viết tắt của "type".

## Bên trong máy

Generics là việc của **trình biên dịch**. Nó làm ba bước:

1. Kiểm tra mọi chỗ dùng `Box<Integer>` có đúng kiểu không.
2. Xoá `T` trong class, thay bằng `Object`.
3. Chèn sẵn phép ép kiểu ở nơi bạn gọi `get()`.

Việc này gọi là **xoá kiểu** (type erasure). Lúc chạy chỉ còn một class `Box`, và chiếc hộp không biết nhãn của nó là gì:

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

`getClass()` hỏi một object xem nó thuộc class nào. Hai hộp cùng trả lời `Box`.

Vậy phép ép kiểu vẫn còn đó, như trong ví dụ đầu tiên. Điểm khác là trình biên dịch viết nó, sau khi đã kiểm tra những gì bạn bỏ vào. Generics ra đời ở Java 5. Làm theo cách này thì code viết từ trước đó vẫn chạy chung được với code mới.

## Chỗ hay sai

**Bỏ sai kiểu vào hộp.** Lỗi này là điều bạn muốn, vì nó hiện ra trước khi chương trình chạy:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

Sửa bằng cách đổi dữ liệu cho đúng kiểu: `amounts.add(Integer.parseInt("45000"))`.

**Điền kiểu nguyên thuỷ.** Kiểu nguyên thuỷ (primitive type) là kiểu mà biến giữ thẳng giá trị, như `int`, `long`, `double`, `boolean`.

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

`T` bị thay bằng `Object`, mà `int` không phải object. Dùng `Integer` thay cho `int`, `Long` thay cho `long`.

**Quên điền kiểu.** Viết `List amounts = new ArrayList();` vẫn biên dịch được, nhưng Java không còn kiểm tra thứ bạn bỏ vào. Bạn quay lại đúng ví dụ đầu tiên. Lúc nào cũng ghi kiểu trong `< >`.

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
