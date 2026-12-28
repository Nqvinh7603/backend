---
title: Đọc lỗi và tìm lỗi
goal: Đọc được thông báo lỗi của Java và lần ra dòng code gây lỗi.
minutes: 16
---

Khoa chạy chương trình tính tiền chi trung bình mỗi ngày và nhận về ba dòng tiếng Anh màu đỏ. Khoa không đọc, đổi đại một chỗ rồi chạy lại. Vẫn đỏ. Đổi thêm chỗ nữa, giờ thì thành lỗi khác. Trong ba dòng đầu tiên đó đã có sẵn tên file, số dòng và lý do.

## Chưa chạy dòng nào đã hỏng

Loại này do trình biên dịch báo. Nó soát cả file, thấy sai thì dừng:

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

Đọc từ đầu dòng: file `Main.java`, dòng 3, không tìm thấy cái tên này. Dấu `^` chỉ vào chỗ có vấn đề, và `symbol` ghi rõ cái tên lạ là biến `totl`. So với dòng tạo biến ở trên là thấy gõ thiếu một chữ a.

Số dòng là nơi máy nhận ra lỗi, có khi nằm sau nơi bạn viết sai. Ở đoạn này dòng 3 mở `{` mà không ai đóng:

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

Máy lấy dấu `}` ở dòng 5 đóng cho `if`, rồi đọc tới hết file mà `main` vẫn còn mở. Dòng bị báo trông đúng thì nhìn ngược lên trên.

Có khi một dấu thiếu kéo ra cả chục lỗi. Đừng sửa cả chục. Sửa lỗi đầu tiên rồi biên dịch lại, nhiều lỗi sau sẽ tự hết.

## Đang chạy thì dừng ngang

Đây là chương trình của Khoa. Chưa có ngày nào được ghi, nên 90.000 đồng bị chia cho 0:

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

Dòng đầu nói chuyện gì xảy ra: `ArithmeticException` là lỗi tính toán, `/ by zero` là chia cho 0. Các dòng `at` nói ở đâu. Lỗi nổ ở hàm `average`, dòng 2, và hàm đó được gọi từ `main`, dòng 8.

Danh sách này tên là stack trace. Nó chính là chồng ngăn nhớ ở bài [Hàm](https://steelreed.com/learn/ham/), chụp lại đúng lúc hỏng: ngăn mới nhất trên cùng, `main` dưới cùng. Chia cho 0 thì không có con số nào để trả về, nên máy bỏ dở `average`, bỏ dở luôn `main`, rồi in chồng đó ra và dừng.

Mở dòng 2 thì công thức chẳng có gì sai. Số 0 từ `main` đưa sang. Vì vậy đọc xong dòng trên cùng, đi dần xuống dưới và hỏi giá trị sai này từ đâu tới.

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

Ba dòng giữa là code có sẵn của Java. Bỏ qua chúng, đi xuống tới dòng đầu tiên có tên file của bạn, ở đây là `Main.java:2`. Chuỗi `"35.000"` có dấu chấm nên không đổi thành số nguyên được.

## Chạy êm mà ra 0%

Tháng này chi 1200 nghìn, riêng ăn uống 300, tức là 25%. Chương trình không báo lỗi gì, chỉ in ra 0%. Không có stack trace vì máy đã làm đúng từng lệnh bạn viết, có điều lệnh đó khác với ý bạn.

Cách thô sơ mà được việc là in một biến ở giữa chừng ra xem:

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

`ratio` đã bằng 0 từ trước phép nhân, vậy khỏi tìm ở phía sau. Hai số nguyên chia nhau thì phần lẻ bị bỏ, 300 / 1200 ra 0. Nhân trước rồi mới chia, `food * 100 / total`, thì ra 25. Sửa xong nhớ xoá dòng `DEBUG`.

Việc đi tìm rồi sửa lỗi như vậy gọi là debug. Phần mềm viết code có công cụ riêng cho nó, tên là debugger. Bạn đánh dấu một dòng, gọi là breakpoint, chương trình chạy tới đó thì dừng cho bạn xem mọi biến, rồi đi từng dòng theo tay bạn bấm. Khung "Chạy từng dòng" ở các bài trước hoạt động giống vậy. Bài sau cài máy xong bạn sẽ dùng thử.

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
