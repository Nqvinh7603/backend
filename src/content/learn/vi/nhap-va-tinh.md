---
title: Nhập dữ liệu và tính toán
goal: Đọc thứ người dùng gõ vào, đổi thành số, rồi tính ra kết quả đúng.
minutes: 15
---

An bán trà đào, 25.000 một ly. Khách đầu mua 3 ly, An viết chương trình có sẵn số 25.000 và số 3, chạy ra 75.000. Khách sau mua 5 ly, An lại mở code ra sửa số 3 thành số 5. Tới khách thứ mười thì An muốn chương trình tự hỏi.

## Hỏi ba câu rồi tính tiền

Ở lần chạy này An gõ `Trà đào`, `25000` và `3`. Khung kết quả chỉ hiện phần chương trình in ra, không hiện chữ An gõ.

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

Gặp `IO.readln()`, máy đứng đợi. An gõ một dòng, nhấn Enter, và dòng đó được đưa cho chương trình. Những gì chương trình nhận từ bên ngoài gọi là đầu vào (input).

Đầu vào lúc nào cũng là chữ, kể cả khi An gõ toàn chữ số. Với máy, `"25000"` vừa gõ vào giống một số điện thoại ghi trên giấy: năm chữ số đứng cạnh nhau, chưa nhân chia gì được. `Integer.parseInt(…)` nhận chữ đó và đưa lại một số `int`. Trong dòng `Integer.parseInt(IO.readln())`, máy làm phần nằm trong ngoặc trước, tức là đọc xong một dòng rồi mới đổi. Cần số `long` thì có `Long.parseLong(…)`.

Dấu `*` là nhân. Dấu `+` ở dòng cuối thì không cộng gì cả. Hễ một bên là `String`, nó nối hai bên lại thành một dòng chữ. Chính chỗ này hay gây ra những tổng tiền kỳ lạ:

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

Máy đi từ trái sang phải. Ở dòng đầu, `"Tổng: "` nối với 2 thành chữ, chữ đó lại nối với 3. Thêm ngoặc tròn thì phép cộng được làm trước.

## Lỡ gõ 45.000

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

Chương trình dừng ngay ở dòng đó. `NumberFormatException` nghĩa là chữ này không đúng dạng một con số, và câu báo ghi lại đúng thứ An đã gõ. `parseInt` không nhận dấu chấm, cũng không nhận dấu cách.

Lần này trình biên dịch không cản, vì nó đâu biết trước An sẽ gõ gì. Lỗi chỉ hiện ra lúc đang chạy. Cách đỡ những lỗi như vậy nằm ở chặng 2, giờ bạn cứ gõ số liền nhau.

## Chia 100.000 đồng cho ba người

Bấm từng dòng, để ý `text` có ngoặc kép còn `total` thì không:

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

`text` là sáu ký tự, mỗi ký tự nằm trong bộ nhớ dưới một mã số riêng. Ký tự `1` chẳng hạn mang mã 49. `parseInt` đi qua từng chữ số rồi tính ra con số thật.

100.000 chia 3 là 33.333,33… nhưng `each` chỉ có 33333. Chia hai số nguyên thì Java bỏ hẳn phần sau dấu phẩy, không làm tròn. `7 / 2` ra 3 dù 3,5 gần 4 hơn. Đồng còn dư lấy ra bằng dấu `%`, đọc là "chia lấy dư": 33333 × 3 là 99999, còn thiếu 1.

Khi một dòng có nhiều phép tính, nhân, chia và `%` làm trước, cộng trừ làm sau, cùng hạng thì từ trái sang. Muốn khác đi thì dùng ngoặc tròn, giống hồi đi học.

## Hai căn hộ, tổng giá âm

Mỗi căn 1,5 tỷ đồng, mua hai căn:

```java run
void main() {
    int price = 1_500_000_000;
    IO.println(price + price);
}
```

```output
-1294967296
```

Đáp án là 3 tỷ, vượt quá 2,1 tỷ mà `int` chứa được. Đi hết số lớn nhất thì `int` vòng về số âm nhỏ nhất rồi đếm tiếp, như đồng hồ cây số chạy hết các con số thì quay lại đầu. Chuyện này gọi là tràn số (overflow).

Đáng ngại là Java không báo gì, chương trình vẫn chạy tiếp với con số sai. Vì vậy số nào có khả năng lớn thì khai báo `long` ngay từ đầu.

## Tự làm

Chia đều tiền ăn cho cả nhóm và in ra phần còn dư. Lần này bạn tự đọc một con số từ đầu vào.

## Tự kiểm tra

::::deep[Tính 15% của 200.000 bằng `15 / 100 * 200_000` thì ra bao nhiêu?]
Ra 0. Máy làm từ trái sang, mà `15 / 100` là chia số nguyên nên đã ra 0. Nhân trước rồi chia sau, `200_000 * 15 / 100`, thì ra 30000.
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
