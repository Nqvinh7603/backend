---
title: Vòng lặp while
goal: Lặp tới khi đạt điều kiện, dù không biết trước phải lặp bao nhiêu lần.
minutes: 12
---

Nam bỏ vào ống tiết kiệm mỗi ngày 30 nghìn, muốn có ít nhất 100 nghìn để mua đôi dép, và muốn biết mất mấy ngày. `for` hợp khi biết trước số lần lặp. Ở đây số lần lặp là đáp án cần tìm, nên ta dùng `while`.

## Vòng lặp while chạy khi điều kiện còn đúng

**`while` kiểm tra điều kiện trước mỗi lần chạy thân: đúng thì chạy, sai thì thoát vòng lặp.**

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

`saved` là số tiền trong ống, tính bằng nghìn đồng. Hết ngày thứ ba có 90, vẫn chưa đủ 100, nên thân chạy thêm một lần và kết quả là 120. Máy không kiểm tra điều kiện ở giữa thân.

Java dịch vòng lặp thành hai lệnh nhảy: điều kiện sai thì nhảy ra ngoài, hết thân thì nhảy về chỗ kiểm tra. `for` cũng vậy, chỉ khác cách viết.

## Lỗi while không chạy lần nào và lỗi while lặp vô hạn

**Sau `while` là điều kiện để lặp tiếp, và trong thân phải có dòng làm cho nó có lúc thành sai.**

Nam định "bỏ ống tới khi đủ 100" và lấy luôn "đủ 100" làm điều kiện:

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

Lúc đầu `0 >= 100` đã sai nên thân không chạy lần nào. Muốn dừng khi `saved >= 100` thì viết ngược lại: `saved < 100`.

Đoạn dưới đây chạy mãi không dừng, gọi là lặp vô hạn (infinite loop):

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

Thân không cộng tiền vào `saved`, nên `0 < 100` luôn đúng. Viết xong một `while`, hãy tìm dòng làm điều kiện thành sai. Lỡ chạy thì trang này tự dừng chương trình khi quá thời gian.

## Dùng while bắt người dùng nhập lại tới khi hợp lệ

**Đọc số một lần trước vòng lặp, rồi chừng nào số chưa hợp lệ thì hỏi và đọc lại.**

Quán mời khách chấm món từ 1 đến 5 sao. Khách này gõ 0, rồi 9, rồi 4:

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

`stars < 1 || stars > 5` nghĩa là nhỏ hơn 1 hoặc lớn hơn 5. Dòng đọc số trong thân không có `int` ở đầu vì nó gán số mới cho biến `stars` đã có, và lần kiểm tra sau dùng số đó.

## Dùng while (true) và break để thoát giữa vòng lặp

**`break` thoát khỏi vòng lặp ngay lập tức, dùng khi tới giữa thân mới biết cần dừng.**

Sổ chi tiêu nhận từng khoản một, gõ 0 nghĩa là đã nhập hết:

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

`while (true)` có điều kiện luôn đúng nên chỉ `break` mới dừng được nó. Máy thoát trước dòng cộng, nên số 0 không bị tính là một khoản chi.

Điều kiện viết được ngay trên dòng `while` thì nên viết ở đó, để người đọc khỏi phải tìm trong thân.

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
