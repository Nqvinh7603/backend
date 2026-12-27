---
title: Chọn một trong nhiều với switch
goal: Viết gọn đoạn code chọn kết quả theo một giá trị, và để trình biên dịch nhắc khi bạn bỏ sót.
minutes: 12
---

Sổ chi tiêu lưu nhóm chi bằng mã số: 1 là ăn uống, 2 là đi lại, 3 là tiền điện, 4 là tiền nước. In tên nhóm bằng `if` thì được, nhưng phải lặp lại `code ==` ở mỗi nhánh. Có mười nhóm thì đọc rất mỏi mắt.

## Nói dễ hiểu

**`switch`** nhìn vào một giá trị rồi chọn đúng một nhánh khớp với nó.

Giống bảng chỉ dẫn trong thang máy toà nhà: tầng 1 là lễ tân, tầng 2 là phòng khám, tầng 3 là văn phòng. Có số tầng, bạn dò trong bảng là ra tên.

## Viết thử

Người dùng gõ `4`.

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

| Phần | Nghĩa |
| --- | --- |
| `switch (code)` | Giá trị đem ra so |
| `case 1 -> "Ăn uống";` | Nếu là 1 thì kết quả là `"Ăn uống"` |
| `case 3, 4 -> …` | Nhiều giá trị chung một kết quả, cách nhau bằng dấu phẩy |
| `default -> …` | Mọi giá trị còn lại |
| `};` | Hết `switch`, rồi dấu `;` kết thúc lệnh gán `String category = …` |

Cả cụm `switch { … }` cho ra **một giá trị**, giống như `2 + 3` cho ra 5. Vì vậy bạn cất được nó vào biến. Cách dùng này gọi là **switch expression**.

`switch` cũng nhận `String`, ví dụ `case "M" -> 5_000;`. Nó so nội dung của chữ, và phân biệt chữ hoa với chữ thường.

Không cần kết quả mà chỉ cần làm một việc, bạn viết `case 1 -> IO.println("Ăn uống");` và bỏ phần gán.

## Bên trong máy

Bấm từng dòng để xem máy đi đâu. Mã xe: 1 là xe đạp, 2 là xe máy, 3 là ô tô. Người dùng gõ `3`.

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

- Máy nhảy thẳng tới nhánh 3, không ghé nhánh 1 và nhánh 2. Lúc biên dịch, Java đã lập sẵn một bảng ghi giá trị nào thì đi tới nhánh nào. Khi chạy, JVM chỉ việc tra bảng đó.
- Chạy xong một nhánh, máy ra khỏi `switch`. Các nhánh khác không chạy.
- Với vài nhánh, `switch` và `if` nhanh gần như nhau. Chọn `switch` vì dễ đọc và khó viết sót.

Vì sao khó viết sót? `fee` phải nhận được một giá trị trong mọi trường hợp. Trình biên dịch thấy có số chưa được nhánh nào lo thì từ chối luôn, không đợi tới lúc chạy.

## Chỗ hay sai

**Thiếu `default`.** Nhóm chi mã 5 thì sao?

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

`switch` này chưa lo hết các giá trị có thể có. `int` có hơn 4 tỷ giá trị, không liệt kê hết được, nên cần `default`.

**Quên `;` sau dấu `}` cuối.**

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

Đây là một lệnh gán trải trên nhiều dòng. Lệnh gán nào cũng kết thúc bằng `;`.

**Dùng `switch` cho khoảng giá trị.** "Từ 6 tới 15 tuổi" là một khoảng, không phải vài giá trị rời nhau. Trường hợp đó dùng `if` với `>=` và `<=` gọn hơn nhiều.

Trong code cũ, bạn sẽ gặp `case 1:` với dấu hai chấm. Ở kiểu đó, mỗi nhánh phải tự kết thúc bằng lệnh `break`, quên thì máy chạy tiếp xuống nhánh dưới. Kiểu mũi tên không có chuyện này.

## Tự làm

Người dùng nhập một tháng, bạn in ra số ngày của tháng đó. Nhiều tháng có chung số ngày, nên bạn không cần viết đủ 12 nhánh.

## Tự kiểm tra

::::deep[Vì sao `switch` ở trên cần `default`, còn `if` thì viết thiếu `else` cũng được?]
`switch` ở trên phải cho ra một giá trị để cất vào biến, nên mọi trường hợp đều phải có kết quả. Câu lệnh `if` chỉ quyết định có chạy một đoạn code hay không, không chạy gì cũng được.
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
