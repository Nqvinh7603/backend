---
title: Generics
goal: Viết một class hay một hàm dùng được cho nhiều kiểu mà vẫn được kiểm tra kiểu.
minutes: 13
---

Bạn viết class `Box` để giữ một ghi chú, trường bên trong kiểu `String`. Hôm sau cần giữ một số tiền, bạn chép class ra và đổi `String` thành `Integer`. Hôm sau nữa cần giữ một ngày, bạn lại chép lần nữa. Ba class giống nhau từng dòng, chỉ khác tên kiểu, và khi tìm ra lỗi thì phải sửa cả ba.

## Dùng trường kiểu Object và lỗi ClassCastException

Mọi class đều kế thừa `Object`, trực tiếp hoặc qua class cha, nên một trường kiểu `Object` chứa được bất kỳ object nào. Vậy có thể chỉ viết một class `Box`:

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

Lỗi nằm ở `(Integer)`. Đó là phép ép kiểu (cast): bạn khẳng định với trình biên dịch rằng `value` là một `Integer`, và nó tin bạn. Tới lúc chạy, Java mới thấy giá trị thật là chuỗi `"45000"` và ném `ClassCastException`. Nếu dòng gán giá trị và dòng lấy ra nằm ở hai file khác nhau thì lỗi này khó tìm.

## Khai báo class và hàm generic với tham số kiểu T

Generics (kiểu tổng quát) cho phép viết class mà chưa chọn kiểu cụ thể. Bạn đặt một cái tên, ở đây là `T`, vào chỗ của kiểu. Người dùng class sẽ ghi kiểu thật vào sau:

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

`T` trong `class Box<T>` gọi là tham số kiểu (type parameter). Bên trong class, bạn dùng nó như một kiểu bình thường. Viết `Box<Integer>` là chọn `Integer` cho `T`, từ đó `get()` trả về `Integer` và bạn không phải ép kiểu nữa. Tên `T` chỉ là thói quen chung, lấy từ chữ "type".

Một hàm cũng có thể có tham số kiểu riêng, như `last`. Trong `<T> T last(List<T> items)`, chữ `<T>` đứng đầu khai báo tham số kiểu của hàm này, chữ `T` kế tiếp là kiểu trả về.

`List<Expense>` bạn dùng mấy bài nay cũng là generics, với kiểu được chọn là `Expense`. Thêm vào danh sách một giá trị sai kiểu thì trình biên dịch báo lỗi ngay:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

Đây cũng là lỗi nhầm chuỗi với số như ví dụ đầu, nhưng nó hiện ra lúc biên dịch, trước khi chương trình chạy. Đổi dữ liệu cho đúng kiểu là hết lỗi: `amounts.add(Integer.parseInt("45000"))`.

## Type erasure: tham số kiểu bị xoá sau khi biên dịch

Chỉ trình biên dịch dùng `<String>` và `<Integer>` để kiểm tra. Lúc chương trình chạy, hai object dưới đây thuộc cùng một class:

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

`getClass()` cho biết một object thuộc class nào, và cả hai object đều thuộc class `Box`. Sau khi kiểm tra mọi chỗ dùng, trình biên dịch xoá `T`, thay bằng `Object`, rồi tự chèn phép ép kiểu vào nơi bạn lấy giá trị ra. Việc này gọi là xoá kiểu (type erasure). Như vậy lúc chạy, `Box<T>` giống class `Box` dùng `Object` ở đầu bài. Khác ở chỗ phép ép kiểu do trình biên dịch viết, sau khi nó đã kiểm tra mọi giá trị được đưa vào.

Java làm như vậy vì generics tới Java 5 mới có, và code viết từ trước đó phải chạy chung được với code mới.

Type erasure cũng để lại một giới hạn bạn sẽ gặp:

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

Cũng để chạy được code cũ, Java vẫn cho biên dịch `List amounts = new ArrayList();`, không ghi kiểu trong `< >`. Cách viết này gọi là raw type. Lúc đó trình biên dịch không kiểm tra kiểu phần tử nữa, và bạn lại có thể gặp `ClassCastException` lúc chạy. Thấy mình viết thiếu `< >` thì hãy thêm vào.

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
