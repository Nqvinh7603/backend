---
title: Đọc lỗi và tìm lỗi
goal: Đọc được thông báo lỗi của Java và lần ra dòng code gây lỗi.
minutes: 16
---

Khoa chạy chương trình tính tiền chi trung bình mỗi ngày và nhận về ba dòng tiếng Anh màu đỏ. Khoa không đọc, sửa đại một chỗ rồi chạy lại. Chương trình vẫn báo lỗi. Sửa thêm chỗ nữa thì ra lỗi khác. Thật ra ba dòng đầu tiên đã ghi sẵn tên file, số dòng và lý do gây lỗi.

## Đọc lỗi biên dịch (compile error)

Lỗi biên dịch được báo trước khi chương trình chạy. Trình biên dịch kiểm tra cả file, nếu thấy code sai thì báo lỗi, và chương trình không chạy dòng nào:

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

Đọc từ đầu dòng: file `Main.java`, dòng 3, không tìm thấy cái tên này. Dấu `^` chỉ vào chỗ có vấn đề, và `symbol` ghi rõ cái tên lạ là biến `totl`. So với dòng tạo biến `total` ở trên thì thấy tên này gõ thiếu chữ `a`.

Số dòng cho biết nơi trình biên dịch nhận ra lỗi, có khi nằm sau nơi bạn viết sai. Ở đoạn này, dòng 3 mở `{` nhưng không có dấu `}` đóng lại:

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

Trình biên dịch dùng dấu `}` ở dòng 5 để đóng khối `if`, rồi đọc tới hết file mà khối `main` vẫn chưa được đóng. Nếu dòng bị báo lỗi trông vẫn đúng, hãy kiểm tra các dòng phía trên nó.

Thiếu một dấu có thể khiến trình biên dịch báo cả chục lỗi. Hãy sửa lỗi đầu tiên rồi biên dịch lại, nhiều lỗi phía sau sẽ tự hết.

## Đọc stack trace khi chương trình dừng vì exception

Loại lỗi thứ hai xảy ra khi chương trình đang chạy, gọi là exception. Đây là chương trình của Khoa. Chưa có ngày nào được ghi, nên 90.000 đồng bị chia cho 0:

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

Dòng đầu nói chuyện gì xảy ra: `ArithmeticException` là lỗi tính toán, `/ by zero` là chia cho 0. Các dòng `at` cho biết lỗi ở đâu. Lỗi xảy ra trong hàm `average`, dòng 2, và hàm đó được gọi từ `main`, dòng 8.

Danh sách này tên là stack trace. Nó liệt kê các hàm đang chạy dở lúc lỗi xảy ra, theo thứ tự của chồng ngăn nhớ (stack) bạn đã gặp ở bài [Hàm](https://steelreed.com/learn/ham/): hàm được gọi sau cùng nằm trên cùng, `main` nằm dưới cùng. Khi gặp phép chia cho 0, Java dừng `average`, dừng luôn `main`, in stack trace rồi kết thúc chương trình.

Công thức ở dòng 2 không sai. Số 0 là do `main` truyền vào. Vì vậy hãy đọc tiếp các dòng `at` bên dưới để tìm xem giá trị sai từ đâu tới.

Stack trace có khi mở đầu bằng những cái tên bạn chưa thấy bao giờ:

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

Ba dòng giữa là code có sẵn của Java. Bạn bỏ qua chúng và tìm dòng đầu tiên có tên file của mình, ở đây là `Main.java:2`. Chuỗi `"35.000"` có dấu chấm nên không đổi thành số nguyên được.

## Debug chương trình không báo lỗi nhưng ra kết quả sai

Tháng này chi 1200 nghìn đồng, trong đó ăn uống 300 nghìn, tức là 25%. Chương trình không báo lỗi gì nhưng in ra 0%. Không có stack trace vì mọi lệnh đều chạy được, chỉ có công thức bị sai.

Cách tìm lỗi đơn giản nhất là in giá trị của một biến ở giữa chương trình:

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

`ratio` đã bằng 0 trước khi nhân với 100, nên lỗi nằm ở phép chia phía trên. Khi chia hai số nguyên, Java bỏ phần thập phân, nên 300 / 1200 ra 0. Nếu nhân trước rồi mới chia, `food * 100 / total`, thì kết quả là 25. Sửa xong nhớ xoá dòng `DEBUG`.

Việc đi tìm rồi sửa lỗi như vậy gọi là debug. Phần mềm viết code có công cụ riêng cho việc này, tên là debugger. Bạn đánh dấu một dòng, gọi là đặt breakpoint. Chương trình chạy tới dòng đó thì tạm dừng để bạn xem giá trị các biến, rồi mỗi lần bạn bấm nút, nó chạy thêm một dòng. Khung "Chạy từng dòng" ở các bài trước hoạt động giống vậy. Bài sau bạn sẽ dùng thử debugger thật.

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
