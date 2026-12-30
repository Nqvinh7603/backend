---
title: Nhập dữ liệu và tính toán
goal: Đọc thứ người dùng gõ vào, đổi thành số, rồi tính ra kết quả đúng.
minutes: 15
---

An bán trà đào, 25.000 một ly. Khách đầu mua 3 ly, khách sau mua 5 ly, mỗi lần An lại mở code ra sửa số. Tới khách thứ mười, An muốn chương trình tự hỏi giá và số ly.

## Đọc dữ liệu với IO.readln và Integer.parseInt

**`IO.readln()` luôn trả về chữ, kể cả khi người dùng gõ toàn chữ số. Muốn tính toán, đổi chữ thành số bằng `Integer.parseInt`.**

An gõ `Trà đào`, `25000` và `3`. Khung kết quả không hiện chữ An gõ.

```java run stdin="Trà đào\n25000\n3"
void main() {
    IO.println("Tên món?");
    String item = IO.readln();
    IO.println("Giá một ly?");
    int price = Integer.parseInt(IO.readln());
    IO.println("Mấy ly?");
    int quantity = Integer.parseInt(IO.readln());

    int total = price * quantity;
    IO.println(item + ": " + total + " đồng");
}
```

```output
Tên món?
Giá một ly?
Mấy ly?
Trà đào: 75000 đồng
```

| Đoạn code | Việc máy làm |
| --- | --- |
| `IO.readln()` | Dừng lại chờ, An gõ một dòng rồi nhấn Enter thì nhận dòng đó. Thứ nhận từ bên ngoài gọi là đầu vào (input) |
| `Integer.parseInt(…)` | Nhận chuỗi `"25000"`, trả về số `int`. Cần số `long` thì có `Long.parseLong(…)` |
| `price * quantity` | Nhân hai số |

Phần trong ngoặc chạy trước, nên `Integer.parseInt(IO.readln())` đọc xong một dòng rồi mới đổi.

Khi một bên là `String` (kiểu chữ), dấu `+` nối hai bên thành một chuỗi. Java tính từ trái sang phải, nên muốn cộng trước thì thêm ngoặc tròn:

```java run
void main() {
    IO.println("Tổng: " + 2 + 3);
    IO.println("Tổng: " + (2 + 3));
}
```

```output
Tổng: 23
Tổng: 5
```

## Gặp lỗi NumberFormatException khi nhập sai dạng số

**`parseInt` chỉ nhận các chữ số liền nhau. Có dấu chấm hay dấu cách thì chương trình dừng vì `NumberFormatException`.**

An chép giá từ bảng hiệu vào, có cả dấu chấm:

```java fails stdin="45.000"
void main() {
    int amount = Integer.parseInt(IO.readln());
    IO.println(amount);
}
```

```output
java.lang.NumberFormatException: For input string: "45.000"
```

Câu báo ghi lại đúng thứ An đã gõ. Trình biên dịch không báo trước được, vì nó không biết An sẽ gõ gì. Lỗi chỉ xuất hiện khi chương trình đang chạy, chặng 2 sẽ dạy cách xử lý.

## Chia số nguyên và lấy phần dư với %

**Chia hai số nguyên thì Java bỏ hẳn phần sau dấu phẩy, không làm tròn. Dấu `%` cho phần dư.**

Chia đều 100.000 đồng cho ba người. Bấm từng dòng, để ý giá trị của `text` có ngoặc kép còn `total` thì không:

```java trace stdin="100000"
void main() {
    String text = IO.readln();
    int total = Integer.parseInt(text);
    int people = 3;
    int each = total / people;
    int left = total % people;
    IO.println("Mỗi người " + each + ", còn dư " + left);
}
```

```output
Mỗi người 33333, còn dư 1
```

| Phép tính | Kết quả trong Java |
| --- | --- |
| `100000 / 3` | 33333, dù kết quả đúng là 33.333,33… |
| `100000 % 3` | 1, vì 33333 × 3 là 99999 |
| `7 / 2` | 3, dù kết quả đúng là 3,5 |

`text` là sáu ký tự, mỗi ký tự nằm trong bộ nhớ dưới một mã số, như `1` mang mã 49. `parseInt` đi qua từng chữ số rồi tính ra con số thật.

Nhân, chia và `%` làm trước, cộng trừ làm sau, cùng mức thì tính từ trái sang. Muốn đổi thứ tự thì dùng ngoặc tròn.

## Tránh tràn số int bằng kiểu long

**`int` chỉ chứa được tới khoảng 2,1 tỷ. Số nào có thể lớn, như tiền, thì khai báo `long` ngay từ đầu.**

Một căn hộ giá 1,5 tỷ đồng. Chương trình này tính tiền mua hai căn:

```java run
void main() {
    int price = 1_500_000_000;
    IO.println(price + price);
}
```

```output
-1294967296
```

Đáp án đúng là 3 tỷ. Khi vượt quá số lớn nhất, `int` quay về số âm nhỏ nhất rồi đếm tiếp từ đó, gọi là tràn số (overflow). Java không báo lỗi, chương trình vẫn chạy tiếp với con số sai.

## Tự làm

Chia đều tiền ăn cho cả nhóm và in ra phần còn dư. Lần này bạn tự đọc một con số từ đầu vào.

## Tự kiểm tra

::::deep[Tính 15% của 200.000 bằng `15 / 100 * 200_000` thì ra bao nhiêu?]
Ra 0. Java tính từ trái sang, mà `15 / 100` là chia số nguyên nên đã ra 0. Nhân trước rồi chia sau, `200_000 * 15 / 100`, thì ra 30000.
::::

::::deep[Chuyện gì xảy ra nếu người dùng gõ số người là 0?]
Chương trình dừng với lỗi `ArithmeticException: / by zero`, vì số nguyên không chia được cho 0. Bài sau dạy cách kiểm tra trước khi chia.
::::

::::deep[`price` là `int` và bằng 1,5 tỷ. Vì sao `long total = price + price;` vẫn ra số âm?]
Vế phải được tính trước. Hai số `int` cộng nhau ra `int`, nên đã tràn trước khi cất vào `long`. `price` cũng phải là `long`.
::::

## Khi phỏng vấn hỏi

:::interview[Trong Java, 5 / 2 ra bao nhiêu? Muốn ra 2.5 thì làm sao?]{level=junior}
**Ra 2, vì hai số nguyên chia nhau cho ra số nguyên và phần thập phân bị bỏ.**

Một bên là `double` thì phần thập phân được giữ, ví dụ `5.0 / 2`. Với hai biến `int`, viết `(double) a / b`: phần `(double)` đổi `a` sang số thập phân trước khi chia. Viết `(double) (a / b)` thì đã muộn, phép chia trong ngoặc làm mất phần thập phân rồi.
:::
