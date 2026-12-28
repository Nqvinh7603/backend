---
title: Chọn một trong nhiều với switch
goal: Viết gọn đoạn code chọn kết quả theo một giá trị, và để trình biên dịch nhắc khi bạn bỏ sót.
minutes: 12
---

Sổ chi tiêu không lưu chữ "Ăn uống" mà lưu mã số cho gọn: 1 là ăn uống, 2 là đi lại, 3 là tiền điện, 4 là tiền nước. Cuối tháng in ra cho người đọc thì phải đổi mã thành tên. Dùng `if` cũng làm được, nhưng `switch` viết gọn hơn.

## Thay chuỗi if else bằng switch expression

Trước hết là cách viết bằng `if`. Người dùng gõ mã `4`:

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

Chương trình chạy đúng. Nhưng `code ==` lặp lại bốn lần, `category =` cũng lặp lại bốn lần, nên khó nhìn ra điều cần biết là mã nào ứng với tên nào.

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

Giá trị cần so sánh nằm trong ngoặc tròn. Mỗi `case` là một nhánh, bên trái mũi tên là giá trị, bên phải là kết quả: `code` bằng 1 thì kết quả là `"Ăn uống"`. Nhiều mã chung một tên thì viết liền nhau, `case 3, 4`. `default` là nhánh cho mọi mã còn lại.

Cả cụm từ chữ `switch` tới dấu `}` cho ra một giá trị, như `2 + 3` cho ra 5, nên gán thẳng vào biến được. Tên của cách dùng này là switch expression. `switch` cũng so sánh được `String`, ví dụ `case "M" -> 5_000;`, và nó phân biệt chữ hoa với chữ thường.

## Sửa lỗi thiếu default và thiếu dấu chấm phẩy

Thử bỏ dòng `default` đi:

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

Câu báo lỗi nói `switch` này chưa có nhánh cho mọi giá trị có thể gặp. `category` phải nhận được một giá trị trong mọi trường hợp, mà mã 5 thì không khớp nhánh nào. `int` có hơn 4 tỷ giá trị, không liệt kê hết được, nên cần `default`.

Đây là chỗ `switch` hơn hẳn chuỗi `if`. Quên một trường hợp trong `if`, chương trình thường vẫn chạy và in ra kết quả sai. Quên trong `switch` này thì trình biên dịch báo lỗi trước khi chương trình chạy.

Lỗi hay gặp thứ hai là thiếu dấu chấm phẩy:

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

Cả khối trên nhiều dòng nhưng thật ra chỉ là một lệnh gán, bắt đầu từ `String category =`. Lệnh gán nào cũng phải kết thúc bằng `;`, nên sau dấu `}` của `switch` phải có thêm dấu `;`.

## Xem switch chạy thẳng tới nhánh khớp

Bãi xe đánh mã 1 cho xe đạp, 2 cho xe máy, 3 cho ô tô. Xe vừa vào mang mã 3:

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

Bấm từng dòng sẽ thấy máy tới thẳng nhánh 3, không so lần lượt với nhánh 1 và 2. Lúc biên dịch, Java đã lập sẵn một bảng ghi giá trị nào thì đi tới nhánh nào, JVM (chương trình chạy code Java) chỉ việc tra bảng đó. Chạy xong một nhánh thì máy ra khỏi `switch`.

Cách này nghe có vẻ nhanh hơn `if`, nhưng với vài nhánh thì khác biệt quá nhỏ để nhận ra. Lý do để chọn `switch` vẫn là dễ đọc và khó viết sót.

## Dùng if cho khoảng giá trị và đọc switch kiểu cũ

"Từ 6 tới 15 tuổi" là một khoảng. Viết bằng `switch` thì phải liệt kê đủ mười số, còn với giá tiền thì không liệt kê hết được. Khi điều kiện là một khoảng, hãy dùng `if` với `>=` và `<=`.

Nếu mỗi nhánh chỉ cần làm một việc, như in ra màn hình, và không cần cho ra giá trị, bạn viết `case 1 -> IO.println("Ăn uống");` và bỏ phần gán ở đầu.

Còn trong code cũ, bạn sẽ thấy `case 1:` với dấu hai chấm. Kiểu đó bắt mỗi nhánh phải tự kết thúc bằng lệnh `break`. Quên một lệnh `break` thì máy chạy tiếp nhánh bên dưới, dù giá trị không khớp. Code mới nên dùng mũi tên.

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
