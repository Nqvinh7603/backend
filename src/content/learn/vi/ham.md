---
title: Hàm
goal: Đặt tên cho một đoạn code, đưa dữ liệu vào và nhận kết quả ra.
minutes: 15
---

Bãi xe của chú Tư có một chương trình nhỏ. Cách tính phí theo giờ nằm ở ba chỗ trong đó: lúc báo giá cho khách, lúc in vé, lúc cộng doanh thu cuối ngày. Hôm tăng giá, người sửa code sửa hai chỗ và quên chỗ thứ ba. Vé in một giá, sổ ghi một giá.

## Viết một lần, gọi ở đâu cũng được

Đưa cách tính phí ra riêng và đặt cho nó một cái tên:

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

Một đoạn code có tên như `parkingFee` gọi là hàm (method). Cần tính phí ở đâu thì gọi tên nó ở đó. Lần tới tăng giá, cả chương trình chỉ có một chỗ phải sửa.

Đọc dòng `int parkingFee(int hours)` từ trái sang: hàm này đưa lại một số `int`, tên là `parkingFee`, và muốn làm việc thì phải được đưa cho một số `int` gọi là `hours`. Thứ phải đưa vào ấy là tham số (parameter). Lúc gọi `parkingFee(4)`, `hours` bằng 4.

`return` đưa kết quả về chỗ gọi, và hàm kết thúc ngay tại đó. Xe gửi 1 giờ gặp `return 5_000;` là xong, không đi xuống hai `return` dưới, nên chẳng cần viết `else`.

`printTicket` có hai tham số, cách nhau bằng dấu phẩy. Nó in ra màn hình chứ không đưa lại con số nào, nên chỗ kiểu trả về ghi `void`, nghĩa là "không trả gì".

Hàm nằm cạnh `main`, viết trước hay sau đều được. Mà nhìn lại thì `void main()`, dòng bạn chép y nguyên từ bài đầu tiên, cũng là một hàm: tên `main`, không nhận gì, không trả gì. Nó chỉ đặc biệt ở chỗ Java tự gọi nó khi chương trình bắt đầu.

## Đã hứa trả một số thì phải trả

Thử viết hàm tính phí mà chỉ lo cho xe gửi ngắn:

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

Chữ `int` ở đầu là lời hứa. Gửi 4 giờ thì hàm chạy tới dấu `}` cuối cùng mà trong tay chẳng có gì để trả. Trình biên dịch thấy có một đường đi như vậy là từ chối, dù ở dưới bạn chỉ gọi `parkingFee(1)`.

## Hai biến cùng tên bill

Hoá đơn 40.000, cộng 5.000 tiền tip. Cả `main` lẫn `addTip` đều có biến tên `bill`. Bấm từng dòng, để ý lúc ngăn `addTip()` hiện ra rồi biến mất:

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

Mỗi lần một hàm được gọi, máy mở cho nó một ngăn nhớ riêng để chứa tham số và biến của nó. Số 40.000 được chép sang ngăn mới, còn `main` đứng đợi ở dòng đó. `bill` trong `addTip` tăng lên 45.000, `bill` của `main` vẫn 40.000, vì đó là hai chỗ khác nhau trong bộ nhớ, chỉ trùng tên. Gặp `return`, con số 45.000 được đưa về, cả ngăn bị bỏ đi, `tip` mất theo.

Các ngăn xếp chồng lên nhau, ngăn mới nằm trên cùng, nên vùng nhớ này tên là stack (chồng). Phần code nhìn thấy được một biến gọi là phạm vi (scope) của biến đó. Biến tạo trong hàm nào thì chỉ hàm đó thấy, nhờ vậy bạn đặt tên thoải mái mà không sợ đụng hàm khác.

Biết chuyện này rồi thì đoán thử đoạn dưới in ra bao nhiêu:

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

Hàm có tính ra 45.000, nhưng dòng `addTip(bill);` không cất kết quả vào đâu nên con số rơi mất. Muốn giữ thì viết `int total = addTip(bill);`. Quên thì máy cũng không nhắc, nên thấy con số không chịu đổi, bạn soát chỗ gọi hàm trước.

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
