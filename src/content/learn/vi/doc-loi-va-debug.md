---
title: Đọc lỗi và tìm lỗi
goal: Đọc được thông báo lỗi của Java và lần ra dòng code gây lỗi.
minutes: 16
---

Màn hình hiện một đống chữ tiếng Anh màu đỏ. Nhiều người lướt qua rồi sửa bừa. Thật ra trong đống chữ đó có sẵn tên file, số dòng và lý do.

## Nói dễ hiểu

Chương trình hỏng theo ba kiểu:

| Kiểu | Dấu hiệu | Tìm ở đâu |
| --- | --- | --- |
| Không biên dịch được | Chương trình chưa chạy dòng nào | Thông báo của trình biên dịch |
| Ném lỗi khi đang chạy | Chạy được một đoạn rồi dừng, có chữ `Exception` | Danh sách các hàm đang chạy lúc đó |
| Chạy xong nhưng sai kết quả | Không có thông báo nào | Tự xem giá trị của biến ở từng bước |

Việc đi tìm và sửa lỗi gọi là **debug**.

## Viết thử

**Kiểu 1: không biên dịch được.** Dòng 3 gõ thiếu một chữ cái:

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

- `Main.java:3` là tên file và số dòng.
- `cannot find symbol` là lý do: có một cái tên máy không biết. Dấu `^` chỉ vào chỗ đó.
- `symbol` ghi rõ tên nào: biến `totl`. So với dòng tạo biến là thấy sai chính tả.

**Kiểu 2: ném lỗi khi đang chạy.** Chia 90.000 đồng cho 0 ngày:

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

- Dòng đầu nói **chuyện gì** xảy ra: `ArithmeticException` là lỗi tính toán, `/ by zero` là chia cho 0.
- Các dòng `at` nói **ở đâu**. Dòng trên cùng là nơi lỗi nổ ra: hàm `average`, dòng 2.
- Dòng dưới là nơi đã gọi hàm đó: `main`, dòng 8.

Lỗi nổ ở dòng 2 nhưng công thức ở đó không sai: số 0 đến từ `main`. Hãy đọc từ trên xuống và hỏi giá trị sai từ đâu tới.

**Kiểu 3: sai kết quả.** Ăn uống hết 300 trên tổng 1200, đáng lẽ phải ra 25%. Chương trình lại in 0%. Cách thô sơ mà được việc: in biến ở giữa chừng ra xem.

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

`ratio` đã sai ngay từ trước phép nhân, vì chia hai số nguyên thì phần lẻ bị bỏ. Sửa thành `food * 100 / total`, tức là nhân trước rồi mới chia. Tìm xong nhớ xoá dòng `DEBUG`.

## Bên trong máy

Danh sách các dòng `at` tên là **stack trace**. Nó là chồng ngăn nhớ ở bài [Hàm](https://steelreed.com/learn/ham/), ghi lại đúng lúc lỗi xảy ra: ngăn mới nhất trên cùng, `main` dưới cùng.

Khi chia cho 0, máy không có con số nào để trả ra. Nó bỏ dở `average`, rồi bỏ dở luôn `main`, vì chưa hàm nào nhận xử lý lỗi này. Hết chồng thì chương trình dừng và in danh sách ra.

Kiểu 3 không có stack trace, vì máy làm đúng từng lệnh bạn viết. Chỉ là lệnh đó khác điều bạn muốn.

Phần mềm viết code có sẵn **debugger**, giúp bạn khỏi phải in từng biến. Bạn đánh dấu một dòng, gọi là **breakpoint**. Chương trình chạy tới đó thì dừng cho bạn xem các biến, rồi đi tiếp từng dòng khi bạn bấm. Khung "Chạy từng dòng" ở các bài trước hoạt động giống vậy.

## Chỗ hay sai

**Tin hoàn toàn vào số dòng.** Máy báo nơi nó **nhận ra** lỗi, có khi nằm sau nơi bạn viết sai. Ở đây dòng 3 mở `{` mà không đóng:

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

Dấu `}` ở dòng 5 được ghép cho `if`, nên hết file mà `main` chưa đóng. Dòng bị báo trông vẫn đúng thì nhìn ngược lên trên. Có nhiều lỗi thì sửa lỗi **đầu tiên** rồi biên dịch lại, vì một dấu thiếu có thể kéo theo nhiều lỗi giả.

**Bỏ cuộc vì stack trace toàn tên lạ.** Mấy dòng đầu có thể là code có sẵn của Java:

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

Đi từ trên xuống tới dòng đầu tiên có **tên file của bạn**. Ở đây là `Main.java:2`: chuỗi có dấu chấm nên không đổi thành số nguyên được.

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
