---
title: Chọn một trong nhiều với switch
goal: Viết gọn đoạn code chọn kết quả theo một giá trị, và để trình biên dịch nhắc khi bạn bỏ sót.
minutes: 12
---

Sổ chi tiêu lưu mã số cho gọn: 1 là ăn uống, 2 là đi lại, 3 là tiền điện, 4 là tiền nước. Cuối tháng in ra thì phải đổi mã thành tên. Dùng `if` cũng được, nhưng `switch` gọn hơn.

## Thay chuỗi if else bằng switch expression

**`switch` ghi mỗi giá trị cạnh kết quả của nó, và cả khối cho ra một giá trị để gán vào biến.**

Viết bằng `if` thì `code ==` và `category =` lặp lại bốn lần:

```java run stdin="4"
void main() {
    int code = Integer.parseInt(IO.readln());
    String category;
    if (code == 1) {
        category = "Ăn uống";
    } else if (code == 2) {
        category = "Đi lại";
    } else if (code == 3 || code == 4) {
        category = "Hoá đơn";
    } else {
        category = "Khác";
    }
    IO.println("Nhóm chi: " + category);
}
```

```output
Nhóm chi: Hoá đơn
```

Viết bằng `switch` thì chỉ còn các cặp mã và tên:

```java run stdin="4"
void main() {
    int code = Integer.parseInt(IO.readln());
    String category = switch (code) {
        case 1 -> "Ăn uống";
        case 2 -> "Đi lại";
        case 3, 4 -> "Hoá đơn";
        default -> "Khác";
    };
    IO.println("Nhóm chi: " + category);
}
```

```output
Nhóm chi: Hoá đơn
```

- Mỗi `case` là một nhánh: bên trái mũi tên là giá trị, bên phải là kết quả.
- `case 3, 4` là nhiều mã chung một tên.
- `default` là nhánh cho mọi mã còn lại.

Dùng `switch` để cho ra một giá trị gọi là switch expression. Nó cũng so được `String`, ví dụ `case "M" -> 5_000;`, có phân biệt chữ hoa với chữ thường.

## Sửa lỗi thiếu default và thiếu dấu chấm phẩy

**Switch expression phải có kết quả cho mọi giá trị, và kết thúc bằng dấu `;` như mọi lệnh gán.**

Thử bỏ dòng `default`:

```java fails
void main() {
    int code = 5;
    String category = switch (code) {
        case 1 -> "Ăn uống";
        case 2 -> "Đi lại";
    };
    IO.println(category);
}
```

```output
error: the switch expression does not cover all possible input values
```

Mã 5 không khớp nhánh nào. `int` có hơn 4 tỷ giá trị, không liệt kê hết được, nên cần `default`. Còn quên một trường hợp trong chuỗi `if` thì chương trình thường vẫn chạy và in kết quả sai.

Lỗi hay gặp thứ hai là thiếu dấu chấm phẩy. Cả khối chỉ là một lệnh gán, nên sau dấu `}` phải có `;`:

```java fails
void main() {
    int code = 2;
    String category = switch (code) {
        case 1 -> "Ăn uống";
        default -> "Khác";
    }
    IO.println(category);
}
```

```output
Main.java:6: error: ';' expected
```

## Xem switch chạy thẳng tới nhánh khớp

**`switch` này đi thẳng tới nhánh khớp, chạy xong nhánh đó thì ra khỏi khối.**

Bãi xe đánh mã 1 cho xe đạp, 2 cho xe máy, 3 cho ô tô:

```java trace stdin="3"
void main() {
    int vehicle = Integer.parseInt(IO.readln());
    int fee = switch (vehicle) {
        case 1 -> 2_000;
        case 2 -> 5_000;
        case 3 -> 25_000;
        default -> 0;
    };
    IO.println("Phí: " + fee);
}
```

```output
Phí: 25000
```

Lúc biên dịch, Java lập sẵn một bảng ghi giá trị nào đi tới nhánh nào. JVM (chương trình chạy code Java) chỉ việc tra bảng, không so lần lượt.

Với vài nhánh thì khác biệt tốc độ so với `if` quá nhỏ. Chọn `switch` vì dễ đọc và khó viết sót.

## Dùng if cho khoảng giá trị và đọc switch kiểu cũ

**Điều kiện là một khoảng thì dùng `if`. Các giá trị liệt kê được thì dùng `switch` với mũi tên.**

| Bạn gặp | Cách viết |
| --- | --- |
| Khoảng như "từ 6 tới 15 tuổi", mức giá tiền | `if` với `>=` và `<=` |
| Nhánh chỉ làm một việc, không cho ra giá trị | `case 1 -> IO.println("Ăn uống");`, bỏ phần gán |
| `case 1:` trong code cũ | Mỗi nhánh phải tự kết thúc bằng `break` |

Ở kiểu cũ, quên `break` thì máy chạy tiếp nhánh bên dưới, dù giá trị không khớp. Code mới nên dùng mũi tên.

## Tự làm

Người dùng nhập một tháng, bạn in ra số ngày của tháng đó. Nhiều tháng có chung số ngày, nên bạn không cần viết đủ 12 nhánh.

## Tự kiểm tra

::::deep[Vì sao `switch` đổi mã ra tên cần `default`, còn `if` thì viết thiếu `else` cũng được?]
`switch` đó phải cho ra một giá trị để cất vào biến, nên mọi trường hợp đều phải có kết quả. Câu lệnh `if` chỉ quyết định có chạy một đoạn code hay không, không chạy gì cũng được.
::::

::::deep[Chuyện gì xảy ra nếu bạn viết `case 2` ở hai nhánh khác nhau?]
Trình biên dịch báo `duplicate case label`. Một giá trị mà dẫn tới hai nhánh thì máy không biết chọn nhánh nào.
::::

::::deep[Giảm giá 10% khi đơn từ 500.000 đồng trở lên. Bạn dùng `if` hay `switch`?]
Dùng `if`, vì đó là một khoảng: 500.000, 500.001 và mọi số lớn hơn. `switch` hợp khi bạn liệt kê được từng giá trị.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào bạn dùng switch thay cho if?]{level=junior}
**Dùng `switch` khi so một biến với nhiều giá trị cố định, dùng `if` khi điều kiện là khoảng hoặc ghép nhiều biến.**

Từ Java 14, `switch` viết bằng mũi tên cho ra được một giá trị, và chạy xong một nhánh là dừng. Khi đó trình biên dịch báo lỗi nếu còn trường hợp chưa có kết quả. Với chuỗi `if`, bỏ sót một trường hợp thì chương trình thường vẫn chạy và cho kết quả sai.
:::
