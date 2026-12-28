---
title: Vòng lặp while
goal: Lặp tới khi đạt điều kiện, dù không biết trước phải lặp bao nhiêu lần.
minutes: 12
---

Nam bỏ ống mỗi ngày 30 nghìn, muốn có ít nhất 100 nghìn để mua đôi dép. Hỏi mấy ngày thì đủ? `for` cần biết trước số lần lặp, mà số lần lặp lại chính là thứ Nam đang hỏi.

## Còn thiếu thì còn bỏ thêm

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

`while` chỉ có một điều kiện trong ngoặc. Còn đúng thì chạy thân rồi quay lại hỏi, sai thì đi tiếp. Tiền trong ống tính bằng nghìn, `saved < 100` nghĩa là còn thiếu.

Nam định để dành 100 mà ra tới 120. Hết ngày thứ ba trong ống có 90, vẫn thiếu, nên thân chạy thêm một lượt trọn vẹn. Máy không canh `saved` từng giây một, nó chỉ hỏi khi quay về dòng `while`.

Bản đã biên dịch của vòng lặp này gồm hai lệnh nhảy: điều kiện sai thì nhảy ra sau vòng lặp, chạy hết thân thì nhảy về chỗ hỏi. `for` dịch ra cũng y như vậy. Hai cách viết chỉ khác nhau với người đọc.

## Nghĩ "tới khi" mà viết "chừng nào"

Trong đầu Nam, câu này là "bỏ ống tới khi đủ 100". Viết nguyên câu đó thành code thì ra:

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

Ống trống trơn. `while` đọc là "chừng nào còn", và lúc đầu `0 >= 100` đã sai nên thân không chạy lần nào. Điều kiện của `while` là điều kiện để lặp tiếp, ngược với điều kiện để dừng. Muốn dừng khi `saved >= 100` thì viết `saved < 100`.

Còn đoạn này thì chạy mãi không dừng:

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

Ngày cứ tăng mà không ai bỏ tiền vào ống. `saved` mãi bằng 0, `0 < 100` mãi đúng. Viết xong một `while`, bạn dò trong thân xem dòng nào làm cho điều kiện có lúc thành sai. Không thấy dòng nào là có chuyện. Lỡ bấm chạy cũng không sao, trang này tự ngắt khi quá thời gian.

## Hỏi lại tới khi khách gõ đúng

Chuyện bỏ ống còn tính nhẩm được số ngày. Chuyện này thì chịu: quán mời khách chấm món từ 1 đến 5 sao, và có người gõ 0, có người gõ 9.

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

Khách này gõ 0, rồi 9, rồi 4. `stars < 1 || stars > 5` là "số chưa hợp lệ", còn chưa hợp lệ thì còn hỏi. Dòng đọc số trong thân cất vào chính biến `stars` cũ, không có `int` ở đầu, nhờ vậy lần hỏi sau mới có câu trả lời khác.

## Gõ 0 là hết

Có khi đang ở giữa thân mới biết đã tới lúc dừng. Sổ chi tiêu nhận từng khoản một, gõ 0 nghĩa là hết:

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

`break` là thoát khỏi vòng lặp ngay tại chỗ. `while (true)` có điều kiện luôn đúng nên chỉ `break` mới dừng được nó. Vì máy thoát trước dòng cộng, số 0 không bị tính là một khoản chi.

Viết kiểu này tiện, đổi lại người đọc phải tìm trong thân mới biết khi nào dừng. Điều kiện nào ghi được lên dòng `while` thì nên ghi ở đó.

## Tự làm

Gửi tiết kiệm một khoản, mỗi năm tiền lãi được cộng vào gốc. Tính xem sau mấy năm thì đủ số tiền bạn cần.

## Tự kiểm tra

::::deep[Nam đổi ý, bỏ ống mỗi ngày 50. Vòng lặp chạy mấy lần, trong ống có bao nhiêu?]
Hai lần, được đúng 100. Quay lại dòng `while`, `100 < 100` sai nên máy dừng. Viết `saved <= 100` thì Nam bỏ thêm một ngày thừa.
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
