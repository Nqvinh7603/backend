---
title: Generics
goal: Viết một class hay một hàm dùng được cho nhiều kiểu mà vẫn được kiểm tra kiểu.
minutes: 13
---

Bạn viết class `Box` để giữ một ghi chú kiểu `String`. Cần giữ số tiền, bạn chép class ra và đổi thành `Integer`. Cần giữ một ngày, bạn lại chép lần nữa. Ba class chỉ khác tên kiểu, và khi tìm ra lỗi thì phải sửa cả ba.

## Dùng trường kiểu Object và lỗi ClassCastException

**Trường kiểu `Object` chứa được mọi object, nhưng lấy ra sai kiểu thì tới lúc chạy mới báo lỗi.**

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

Mọi class đều kế thừa `Object`, nên `value` nhận cả chuỗi `"45000"`. `(Integer)` là phép ép kiểu (cast): bạn khẳng định `value` là một `Integer`, và trình biên dịch tin bạn. Lúc chạy, Java mới thấy đó là chuỗi.

Nếu dòng gán và dòng lấy ra nằm ở hai file khác nhau thì lỗi này khó tìm.

## Khai báo class và hàm generic với tham số kiểu T

**Generics (kiểu tổng quát) cho phép viết class một lần với tên kiểu `T`, người dùng class ghi kiểu thật vào sau.**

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

| Viết | Nghĩa là |
| --- | --- |
| `class Box<T>` | `T` là tham số kiểu (type parameter), dùng như một kiểu bình thường |
| `Box<Integer>` | Chọn `Integer` cho `T`, nên `get()` trả về `Integer`, không cần ép kiểu |
| `<T> T last(...)` | `<T>` khai báo tham số kiểu của riêng hàm này, `T` kế tiếp là kiểu trả về |

`List<Expense>` bạn dùng mấy bài nay cũng là generics. Thêm một giá trị sai kiểu thì trình biên dịch báo ngay, trước khi chương trình chạy:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

Đổi dữ liệu cho đúng kiểu là hết lỗi: `amounts.add(Integer.parseInt("45000"))`.

## Type erasure: tham số kiểu bị xoá sau khi biên dịch

**Tham số kiểu chỉ dùng để kiểm tra lúc biên dịch. Lúc chạy, `Box<String>` và `Box<Integer>` là cùng một class.**

`getClass()` cho biết một object thuộc class nào:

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

Trình biên dịch làm ba việc, gọi là xoá kiểu (type erasure):

1. Kiểm tra mọi chỗ dùng.
2. Xoá `T`, thay bằng `Object`.
3. Tự chèn phép ép kiểu vào nơi bạn lấy giá trị ra.

Java làm vậy để code viết trước Java 5, khi chưa có generics, vẫn chạy chung được với code mới. Cách này để lại một giới hạn:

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

`T` bị thay bằng `Object`, mà `int` là kiểu nguyên thuỷ, không phải object. Hãy dùng `Integer` thay cho `int`, `Long` thay cho `long`.

Java vẫn cho viết thiếu `< >`, như `List amounts = new ArrayList();`, gọi là raw type. Khi đó kiểu phần tử không được kiểm tra, và `ClassCastException` lại có thể xảy ra. Hãy thêm `< >` vào.

## Tự làm

Có sẵn một class chỉ nhớ được ghi chú. Bạn biến nó thành class dùng được cho cả ghi chú lẫn số tiền, không chép ra class thứ hai.

## Tự kiểm tra

::::deep[Lỗi lúc biên dịch tốt hơn lỗi lúc chạy ở điểm nào?]
Bạn thấy nó ngay khi đang viết code. Lỗi lúc chạy chỉ hiện khi chương trình chạy đúng vào đoạn code đó, có thể là trên máy khách hàng, nhiều tháng sau.
::::

::::deep[`Box<String>` và `Box<Integer>` là hai class khác nhau phải không?]
Không. Lúc chạy chỉ có một class `Box`. Chỉ trình biên dịch phân biệt hai cách viết đó.
::::

::::deep[Trong `<T> T last(List<T> items)`, vì sao cần chữ `<T>` đứng đầu?]
Nó khai báo rằng `T` là tham số kiểu của riêng hàm này. Thiếu nó, Java đi tìm một class tên là `T` và báo `cannot find symbol`.
::::

## Khi phỏng vấn hỏi

:::interview[Generics để làm gì?]{level=junior}
**Để viết code dùng chung cho nhiều kiểu mà vẫn được trình biên dịch kiểm tra kiểu.**

Không có nó, bạn phải dùng `Object` và tự ép kiểu, sai thì tới lúc chạy mới biết. Kiểm tra xong, trình biên dịch xoá tham số kiểu, nên lúc chạy `List<String>` và `List<Integer>` cùng một class. Vì vậy cũng không có `List<int>`.
:::
