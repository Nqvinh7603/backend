---
title: Vòng lặp while
goal: Lặp tới khi đạt điều kiện, dù không biết trước phải lặp bao nhiêu lần.
minutes: 12
---

Bạn hỏi khách chấm món ăn từ 1 đến 5 sao. Có người gõ 0, có người gõ 9. Bạn phải hỏi lại tới khi nhận được số hợp lệ, mà không biết trước sẽ phải hỏi mấy lần. `for` cần một con số để đếm, còn ở đây bạn chỉ có một điều kiện.

## Nói dễ hiểu

`while` lặp lại một đoạn code **chừng nào điều kiện còn đúng**. Điều kiện sai thì dừng.

Giống như nêm nồi canh: còn nhạt thì thêm chút muối rồi nếm lại. Không ai định trước là nêm mấy lần. Mỗi lần nếm là một lần kiểm tra điều kiện.

## Viết thử

```java run stdin="0\n9\n4"
void main() {
    IO.println("Chấm món ăn từ 1 đến 5 sao:");
    int stars = Integer.parseInt(IO.readln());
    while (stars < 1 || stars > 5) {
        IO.println("Chỉ nhận từ 1 đến 5, nhập lại:");
        stars = Integer.parseInt(IO.readln());
    }
    IO.println("Đã ghi " + stars + " sao");
}
```

```output
Chấm món ăn từ 1 đến 5 sao:
Chỉ nhận từ 1 đến 5, nhập lại:
Chỉ nhận từ 1 đến 5, nhập lại:
Đã ghi 4 sao
```

Ở lần chạy này, người dùng gõ lần lượt 0, 9 rồi 4.

- `stars < 1 || stars > 5`: số nhỏ hơn 1 **hoặc** lớn hơn 5, tức là số chưa hợp lệ. Còn chưa hợp lệ thì còn hỏi.
- Dòng `stars = …` trong thân đọc số mới vào **chính biến đó**. Nhờ vậy lần kiểm tra sau có thể ra kết quả khác.

Có khi bạn chỉ biết lúc nào dừng khi đang ở giữa thân. Lúc đó dùng `break`, nghĩa là "thoát khỏi vòng lặp ngay":

```java run stdin="35000\n20000\n0"
void main() {
    int total = 0;
    while (true) {
        int amount = Integer.parseInt(IO.readln());
        if (amount == 0) {
            break;
        }
        total = total + amount;
    }
    IO.println("Tổng chi: " + total);
}
```

```output
Tổng chi: 55000
```

`while (true)` có điều kiện luôn đúng, nên chỉ `break` mới dừng được nó. Người dùng gõ 0 là hết khoản chi, và số 0 không bị cộng vào tổng.

## Bên trong máy

Mỗi ngày bạn bỏ ống 30 nghìn, muốn có ít nhất 100 nghìn. Bấm từng dòng để xem máy quyết định dừng lúc nào.

```java trace
void main() {
    int saved = 0;
    int days = 0;
    while (saved < 100) {
        saved = saved + 30;
        days++;
    }
    IO.println(days + " ngày, được " + saved + " nghìn");
}
```

```output
4 ngày, được 120 nghìn
```

Máy không canh chừng `saved` liên tục. Nó chỉ xét điều kiện **ở dòng `while`**, trước mỗi vòng. Vì vậy thân vòng lặp luôn chạy trọn rồi mới tới lượt kiểm tra tiếp theo.

Khi biên dịch, vòng lặp trở thành hai lệnh nhảy. Lệnh thứ nhất nằm ở chỗ kiểm tra: điều kiện sai thì nhảy ra sau vòng lặp. Lệnh thứ hai nằm ở cuối thân: nhảy về chỗ kiểm tra. `for` cũng được dịch ra đúng kiểu này. Hai cách viết khác nhau ở chỗ người đọc thấy gì, không khác ở việc máy làm.

## Chỗ hay sai

**Quên đổi biến trong điều kiện.** Đoạn này không bao giờ dừng:

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

`saved` mãi bằng 0 nên `0 < 100` luôn đúng. Viết xong một `while`, hãy tìm trong thân dòng nào làm cho điều kiện có thể thành sai. Lỡ chạy rồi cũng không sao: trang này tự ngắt chương trình khi quá thời gian.

**Viết điều kiện dừng thay cho điều kiện lặp.** Bạn nghĩ "lặp **tới khi** đủ 100", rồi viết đúng như vậy:

```java run
void main() {
    int saved = 0;
    while (saved >= 100) {
        saved = saved + 30;
    }
    IO.println("Để dành được: " + saved);
}
```

```output
Để dành được: 0
```

`while` nghĩa là "chừng nào còn", không phải "tới khi". Lúc đầu `0 >= 100` sai, nên thân không chạy lần nào. Muốn dừng khi `saved >= 100` thì phải viết điều ngược lại: `saved < 100`.

## Tự làm

Gửi tiết kiệm một khoản, mỗi năm tiền lãi được cộng vào gốc. Tính xem sau mấy năm thì đủ số tiền bạn cần.

## Tự kiểm tra

::::deep[Bỏ ống mỗi ngày 30, mục tiêu 100. Vì sao kết quả là 120 mà không phải 100?]
Hết ngày thứ ba `saved` là 90, vẫn nhỏ hơn 100 nên máy chạy thêm một vòng. Vòng đó cộng trọn 30. Điều kiện chỉ được xét trước mỗi vòng, không xét giữa chừng.
::::

::::deep[Trong ví dụ chấm sao, chuyện gì xảy ra nếu người dùng gõ 4 ngay lần đầu?]
Điều kiện sai ngay lần kiểm tra đầu tiên, nên thân không chạy lần nào. Chương trình đi thẳng xuống dòng in "Đã ghi 4 sao".
::::

::::deep[In ra các số từ 1 đến 10 thì nên chọn `for` hay `while`, vì sao?]
Nên chọn `for`. Bạn biết trước số lần, và `for` gom biến đếm, điều kiện, bước tăng vào một dòng nên khó quên `i++`. Viết bằng `while` vẫn chạy đúng, chỉ khó đọc hơn.
::::

## Khi phỏng vấn hỏi

:::interview[while và do-while khác nhau ở điểm nào?]{level=junior}
**`while` kiểm tra điều kiện trước khi chạy thân, `do-while` chạy thân xong mới kiểm tra.**

Vì vậy thân của `while` có thể không chạy lần nào, còn thân của `do { … } while (điều kiện);` chạy ít nhất một lần. `do-while` hợp với việc lúc nào cũng phải làm một lần rồi mới biết có lặp không, như hiện menu và chờ người dùng chọn. Trong code thật, `while` gặp nhiều hơn hẳn.
:::
