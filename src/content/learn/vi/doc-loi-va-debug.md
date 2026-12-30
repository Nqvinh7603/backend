---
title: Đọc lỗi và tìm lỗi
goal: Đọc được thông báo lỗi của Java và lần ra dòng code gây lỗi.
minutes: 16
---

Khoa chạy chương trình tính tiền chi trung bình mỗi ngày và nhận về ba dòng tiếng Anh màu đỏ. Khoa không đọc, sửa đại một chỗ rồi chạy lại, và vẫn gặp lỗi. Thật ra ba dòng đó đã ghi sẵn tên file, số dòng và lý do.

## Đọc lỗi biên dịch (compile error)

**Lỗi biên dịch được báo trước khi chương trình chạy, kèm tên file, số dòng và lý do.**

```java fails
void main() {
    int total = 75_000;
    IO.println(totl);
}
```

```output
Main.java:3: error: cannot find symbol
    IO.println(totl);
               ^
  symbol:   variable totl
  location: class Main
1 error
```

| Thông báo | Nghĩa là |
| --- | --- |
| `Main.java:3` | File `Main.java`, dòng 3 |
| `cannot find symbol` | Không tìm thấy cái tên này |
| Dấu `^` | Chỗ có vấn đề |
| `variable totl` | Tên lạ là biến `totl`, gõ thiếu chữ `a` |

Số dòng là nơi trình biên dịch nhận ra lỗi, có khi nằm sau nơi bạn viết sai. Ở đây dòng 3 mở `{` mà không đóng:

```java fails
void main() {
    int total = 5;
    if (total > 3) {
        IO.println(total);
}
```

```output
Main.java:5: error: reached end of file while parsing
```

Dấu `}` ở dòng 5 đóng khối `if`, nên khối `main` vẫn chưa được đóng khi hết file.

- Dòng bị báo lỗi trông vẫn đúng thì kiểm tra các dòng phía trên.
- Thiếu một dấu có thể sinh cả chục lỗi. Sửa lỗi đầu tiên rồi biên dịch lại, nhiều lỗi sau sẽ tự hết.

## Đọc stack trace khi chương trình dừng vì exception

**Stack trace cho biết lỗi gì và ở dòng nào. Tìm dòng đầu tiên có tên file của bạn.**

Lỗi xảy ra khi chương trình đang chạy gọi là exception. Khoa chưa ghi ngày nào, nên 90.000 đồng bị chia cho 0:

```java fails
int average(int total, int days) {
    return total / days;
}

void main() {
    int total = 90_000;
    int days = 0;
    IO.println("Trung bình: " + average(total, days));
}
```

```output
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Main.average(Main.java:2)
	at Main.main(Main.java:8)
```

| Dòng | Nghĩa là |
| --- | --- |
| `ArithmeticException: / by zero` | Lỗi tính toán: chia cho 0 |
| `at Main.average(Main.java:2)` | Lỗi ở hàm `average`, dòng 2 |
| `at Main.main(Main.java:8)` | `main` gọi hàm đó ở dòng 8 |

Stack trace liệt kê các hàm đang chạy dở lúc có lỗi, hàm gọi sau cùng nằm trên cùng, như chồng ngăn nhớ (stack) ở bài [Hàm](https://steelreed.com/learn/ham/). In xong, chương trình kết thúc.

Công thức ở dòng 2 không sai, số 0 là do `main` truyền vào. Vì vậy hãy đọc tiếp các dòng `at` bên dưới để tìm giá trị sai từ đâu tới.

Có khi stack trace mở đầu bằng những tên lạ:

```java fails
void main() {
    int amount = Integer.parseInt("35.000");
    IO.println(amount);
}
```

```output
Exception in thread "main" java.lang.NumberFormatException: For input string: "35.000"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:565)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at Main.main(Main.java:2)
```

Ba dòng giữa là code có sẵn của Java, bỏ qua chúng. Dòng của bạn là `Main.java:2`: chuỗi `"35.000"` có dấu chấm nên không đổi thành số nguyên được.

## Debug chương trình không báo lỗi nhưng ra kết quả sai

**Kết quả sai mà không báo lỗi thì in một biến ở giữa chương trình để biết sai từ đâu.**

Tháng này chi 1200 nghìn đồng, ăn uống 300 nghìn, tức là 25%. Chương trình in ra 0%. Không có stack trace vì mọi lệnh đều chạy được, chỉ công thức sai.

```java run
void main() {
    int food = 300;
    int total = 1_200;
    int ratio = food / total;
    IO.println("DEBUG ratio = " + ratio);
    int percent = ratio * 100;
    IO.println("Ăn uống chiếm " + percent + "%");
}
```

```output
DEBUG ratio = 0
Ăn uống chiếm 0%
```

1. `ratio` đã bằng 0 trước khi nhân, nên lỗi nằm ở phép chia phía trên.
2. Chia hai số nguyên, Java bỏ phần thập phân: 300 / 1200 ra 0.
3. Nhân trước rồi mới chia, `food * 100 / total`, thì ra 25.
4. Sửa xong nhớ xoá dòng `DEBUG`.

Tìm rồi sửa lỗi như vậy gọi là debug. Phần mềm viết code có công cụ cho việc này, tên là debugger: chương trình dừng ở dòng bạn đánh dấu (breakpoint) để bạn xem các biến, rồi chạy tiếp từng dòng. Bài sau bạn sẽ dùng thử.

## Tự làm

Chương trình thống kê chi tiêu dưới đây có đúng 3 lỗi: một lỗi làm nó dừng giữa chừng, hai lỗi cho ra kết quả sai. Có lỗi chỉ lộ ra sau khi bạn sửa lỗi trước nó.

## Tự kiểm tra

::::deep[Stack trace có hai dòng: `at Main.average(Main.java:2)` rồi `at Main.main(Main.java:8)`. Hàm nào gọi hàm nào?]
`main` gọi `average` ở dòng 8. Dòng trên cùng là hàm đang chạy lúc lỗi xảy ra, dòng ngay dưới là nơi gọi nó.
::::

::::deep[Vì sao code chia cho 0 ở trên vẫn biên dịch được?]
Trình biên dịch kiểm tra cách viết và kiểu dữ liệu, không chạy thử chương trình. Phải chạy thì mới biết `days` bằng 0.
::::

::::deep[Chương trình in sai tổng tiền và không báo lỗi gì. Bạn bắt đầu từ đâu?]
Chọn một đầu vào nhỏ mà bạn tính tay được. In biến ở giữa chừng rồi so với số tính tay. Chỗ khác nhau đầu tiên là chỗ cần xem kỹ.
::::

## Khi phỏng vấn hỏi

:::interview[Chương trình chạy ra kết quả sai, bạn tìm lỗi thế nào?]{level=junior}
**Tìm một đầu vào nhỏ làm lỗi xuất hiện lại được, rồi thu hẹp dần tới dòng đầu tiên cho giá trị sai.**

Đặt breakpoint hoặc in biến ở khoảng giữa. Giá trị ở đó còn đúng thì lỗi nằm phía sau, đã sai thì lỗi nằm phía trước. Hiểu nguyên nhân rồi mới sửa, và chạy lại đúng đầu vào đó để chắc là đã hết.
:::
