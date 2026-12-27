---
title: Hàm
goal: Đặt tên cho một đoạn code, đưa dữ liệu vào và nhận kết quả ra.
minutes: 15
---

Đoạn `if` tính phí gửi xe nằm ở ba chỗ trong chương trình: lúc báo giá, lúc in vé, lúc cộng doanh thu. Bãi xe tăng giá, bạn sửa hai chỗ và quên chỗ thứ ba. Vé in một giá, sổ ghi một giá.

## Nói dễ hiểu

**Hàm** (method) là một đoạn code có tên. Bạn viết nó một lần, rồi gọi tên nó ở bất cứ chỗ nào cần.

Hàm giống quầy nước ép: đưa cam vào, nhận ly nước ra. Bạn chỉ cần biết đưa gì vào và nhận gì ra, không cần biết bên trong ép thế nào.

## Viết thử

```java run
int parkingFee(int hours) {
    if (hours <= 2) {
        return 5_000;
    }
    if (hours <= 6) {
        return 10_000;
    }
    return 20_000;
}

void printTicket(String plate, int hours) {
    IO.println(plate + ": " + parkingFee(hours) + " đồng");
}

void main() {
    printTicket("59-X1 123.45", 1);
    printTicket("51-F1 678.90", 4);
}
```

```output
59-X1 123.45: 5000 đồng
51-F1 678.90: 10000 đồng
```

Các hàm nằm cạnh `main` trong cùng một file. Viết trước hay sau `main` đều được. Đọc dòng `int parkingFee(int hours)` từ trái sang:

| Phần | Nghĩa |
| --- | --- |
| `int` đứng đầu | Hàm trả ra một số nguyên |
| `parkingFee` | Tên hàm, nói nó làm gì |
| `(int hours)` | **Tham số** (parameter): thứ hàm cần được đưa vào |
| `return 5_000;` | Trả 5000 về chỗ gọi, và hàm kết thúc ngay tại đây |

`return` kết thúc hàm, nên khi gửi 1 giờ, máy không đi tới hai `return` bên dưới. Vì vậy ở đây không cần `else`.

`printTicket` có hai tham số, cách nhau bằng dấu phẩy. Nó chỉ in chứ không đưa ra kết quả nào, nên chỗ kiểu trả về ghi `void`, nghĩa là "không trả gì".

Vậy là bạn đọc được dòng vẫn chép y nguyên từ bài đầu tiên. `void main()` là một hàm tên `main`, không nhận gì, không trả gì. Điều đặc biệt duy nhất: khi chương trình bắt đầu, Java tự gọi hàm có tên này.

## Bên trong máy

Mỗi lần một hàm được gọi, máy mở cho nó **một ngăn nhớ riêng** để chứa tham số và biến của nó. Hàm xong thì ngăn đó bị bỏ. Các ngăn xếp chồng lên nhau, nên vùng nhớ này tên là **stack** (chồng).

Bấm từng dòng. Để ý lúc ngăn `addTip()` xuất hiện, lúc nó biến mất, và hai biến cùng tên `bill`.

```java trace
int addTip(int bill) {
    int tip = 5_000;
    bill = bill + tip;
    return bill;
}

void main() {
    int bill = 40_000;
    int total = addTip(bill);
    IO.println("bill = " + bill);
    IO.println("total = " + total);
}
```

```output
bill = 40000
total = 45000
```

- Lúc gọi `addTip(bill)`, máy **chép** số 40000 sang ngăn mới. `main` đứng chờ ở dòng đó.
- `bill` trong `addTip` là một biến khác, chỉ trùng tên. Nó đổi thành 45000, còn `bill` của `main` vẫn là 40000.
- Gặp `return`, máy đưa con số 45000 về chỗ gọi, rồi bỏ cả ngăn. `tip` mất theo.

Biến tạo trong hàm nào thì chỉ hàm đó thấy. Vùng code thấy được một biến gọi là **phạm vi** (scope) của nó. Nhờ vậy bạn đặt tên biến trong hàm này mà không sợ làm hỏng hàm khác.

## Chỗ hay sai

**Gọi hàm rồi bỏ quên kết quả.**

```java run
int addTip(int bill) {
    return bill + 5_000;
}

void main() {
    int bill = 40_000;
    addTip(bill);
    IO.println(bill);
}
```

```output
40000
```

Hàm có tính ra 45000, nhưng không ai giữ lại con số đó. Hàm có `return` thì hãy cất kết quả vào biến, như `int total = addTip(bill);`, hoặc dùng nó ngay.

**Có trường hợp không trả gì.**

```java fails
int parkingFee(int hours) {
    if (hours <= 2) {
        return 5_000;
    }
}

void main() {
    IO.println(parkingFee(1));
}
```

```output
error: missing return statement
```

Bạn đã hứa trả ra một `int`. Nếu `hours` là 4 thì hàm đi hết mà không có gì để trả, nên máy từ chối ngay lúc biên dịch. Mọi nhánh của hàm phải kết thúc bằng `return`.

## Tự làm

Viết hàm tính phí giao hàng từ quãng đường và giá trị đơn. Phần nhập và in đã có sẵn, bạn chỉ viết thân hàm.

## Tự kiểm tra

::::deep[Vì sao nên tách đoạn tính phí ra một hàm, dù chương trình vẫn chạy khi viết hết trong `main`?]
Đoạn đó chỉ còn nằm một chỗ, đổi giá thì sửa một lần. Tên hàm cũng nói thay cho lời giải thích: đọc `parkingFee(hours)` là hiểu. Và bạn thử riêng được từng hàm khi nghi nó sai.
::::

::::deep[Chuyện gì xảy ra nếu `main` in biến `tip` được tạo trong `addTip`?]
Không biên dịch được, lỗi `cannot find symbol`. `tip` nằm trong ngăn nhớ của `addTip`, `main` không nhìn thấy nó. Cần giá trị nào thì hàm phải `return` giá trị đó.
::::

::::deep[Một hàm được gọi ba lần thì biến trong hàm có nhớ giá trị từ lần trước không?]
Không. Mỗi lần gọi là một ngăn mới, biến được tạo lại từ đầu. Ngăn của lần trước đã bị bỏ khi hàm kết thúc.
::::

## Khi phỏng vấn hỏi

:::interview[Chuyện gì xảy ra trong bộ nhớ khi một hàm được gọi?]{level=junior}
**Máy đặt thêm một ngăn (stack frame) lên stack, chứa tham số và biến cục bộ của lần gọi đó, rồi bỏ ngăn khi hàm kết thúc.**

Giá trị truyền vào được chép sang ngăn mới, nên gán lại tham số không làm đổi biến ở nơi gọi. Vì mỗi lần gọi chiếm một ngăn, một hàm tự gọi lại chính nó mãi không dừng sẽ làm đầy stack, và chương trình dừng với lỗi `StackOverflowError`.
:::
