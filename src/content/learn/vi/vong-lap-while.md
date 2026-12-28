---
title: Vòng lặp while
goal: Lặp tới khi đạt điều kiện, dù không biết trước phải lặp bao nhiêu lần.
minutes: 12
---

Nam bỏ vào ống tiết kiệm mỗi ngày 30 nghìn, muốn có ít nhất 100 nghìn để mua đôi dép, và muốn biết mất mấy ngày. `for` hợp khi biết trước số lần lặp, còn ở đây số lần lặp là đáp án cần tìm, nên ta dùng `while`.

## Vòng lặp while chạy khi điều kiện còn đúng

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

`while` chỉ có một điều kiện trong ngoặc. Điều kiện đúng thì máy chạy thân rồi quay lại kiểm tra, sai thì máy thoát vòng lặp. `saved` là số tiền trong ống, tính bằng nghìn đồng, nên `saved < 100` nghĩa là chưa đủ tiền.

Nam cần 100 nhưng kết quả là 120. Hết ngày thứ ba trong ống có 90, vẫn chưa đủ, nên thân chạy thêm một lần. Máy chỉ kiểm tra điều kiện khi quay về dòng `while`, không kiểm tra ở giữa thân.

Khi biên dịch, Java đổi vòng lặp này thành hai lệnh nhảy: điều kiện sai thì nhảy ra sau vòng lặp, chạy hết thân thì nhảy về chỗ kiểm tra điều kiện. `for` cũng được dịch như vậy, nên hai loại chỉ khác ở cách viết.

## Lỗi while không chạy lần nào và lỗi while lặp vô hạn

Nam định "bỏ ống tới khi đủ 100". Nếu lấy "đủ 100" làm điều kiện của `while` thì code sai:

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

Kết quả là 0. `while` có nghĩa là "trong khi điều kiện còn đúng thì lặp". Lúc đầu `0 >= 100` đã sai nên thân không chạy lần nào. Điều kiện của `while` là điều kiện để lặp tiếp, ngược với điều kiện để dừng. Muốn dừng khi `saved >= 100` thì viết `saved < 100`.

Đoạn dưới đây chạy mãi không dừng, gọi là lặp vô hạn (infinite loop):

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

Thân vòng lặp tăng `days` nhưng không cộng tiền vào `saved`, nên `saved` luôn bằng 0 và `0 < 100` luôn đúng. Viết xong một `while`, bạn nên tìm trong thân dòng làm cho điều kiện có lúc thành sai. Thiếu dòng đó thì vòng lặp thường chạy mãi. Nếu bạn lỡ chạy, trang này tự dừng chương trình khi quá thời gian.

## Dùng while bắt người dùng nhập lại tới khi hợp lệ

Ví dụ này không thể tính trước số lần lặp: quán mời khách chấm món từ 1 đến 5 sao, và có người gõ 0, có người gõ 9.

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

Khách này gõ 0, rồi 9, rồi 4. Điều kiện `stars < 1 || stars > 5` nghĩa là nhỏ hơn 1 hoặc lớn hơn 5, tức là số chưa hợp lệ, nên chương trình hỏi lại. Dòng đọc số trong thân không có `int` ở đầu vì nó gán số mới cho biến `stars` đã có, và lần kiểm tra sau dùng số mới đó.

## Dùng while (true) và break để thoát giữa vòng lặp

Có khi chương trình chạy tới giữa thân mới biết cần dừng. Ví dụ, Sổ chi tiêu nhận từng khoản một, gõ 0 nghĩa là đã nhập hết:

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

`break` là lệnh thoát khỏi vòng lặp ngay lập tức. `while (true)` có điều kiện luôn đúng nên chỉ `break` mới dừng được nó. Vì máy thoát trước dòng cộng, số 0 không bị tính là một khoản chi.

Cách viết này tiện, nhưng người đọc phải tìm trong thân vòng lặp mới biết khi nào nó dừng. Nếu điều kiện viết được ngay trên dòng `while` thì nên viết ở đó.

## Tự làm

Gửi tiết kiệm một khoản, mỗi năm tiền lãi được cộng vào gốc. Tính xem sau mấy năm thì đủ số tiền bạn cần.

## Tự kiểm tra

::::deep[Nam đổi ý, bỏ ống mỗi ngày 50. Vòng lặp chạy mấy lần, trong ống có bao nhiêu?]
Hai lần, được đúng 100. Quay lại dòng `while`, `100 < 100` sai nên máy dừng. Nếu viết `saved <= 100` thì vòng lặp chạy thừa một lần, thành ba ngày.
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
