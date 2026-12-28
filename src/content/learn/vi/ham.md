---
title: Hàm
goal: Đặt tên cho một đoạn code, đưa dữ liệu vào và nhận kết quả ra.
minutes: 15
---

Bãi xe của chú Tư có một chương trình nhỏ. Cách tính phí theo giờ nằm ở ba chỗ trong đó: lúc báo giá cho khách, lúc in vé, lúc cộng doanh thu cuối ngày. Hôm tăng giá, người sửa code sửa hai chỗ và quên chỗ thứ ba. Kết quả là giá in trên vé khác với giá ghi trong sổ.

## Viết hàm có tham số và giá trị trả về

Cách sửa là viết phần tính phí ở một chỗ duy nhất và đặt tên cho nó:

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

Một đoạn code có tên như `parkingFee` gọi là hàm (method). Chỗ nào cần tính phí thì viết tên hàm ở đó, việc này gọi là gọi hàm. Lần tới tăng giá, cả chương trình chỉ có một chỗ phải sửa.

Đọc dòng `int parkingFee(int hours)` từ trái sang: hàm này trả về một số `int`, tên là `parkingFee`, và cần nhận vào một số `int` tên là `hours`. Dữ liệu mà hàm cần nhận vào gọi là tham số (parameter). Lúc gọi `parkingFee(4)`, `hours` bằng 4.

`return` trả kết quả về chỗ gọi hàm, và hàm kết thúc ngay tại đó. Với xe gửi 1 giờ, hàm chạy `return 5_000;` rồi dừng, không chạy tới hai `return` bên dưới, nên không cần viết `else`.

`printTicket` có hai tham số, cách nhau bằng dấu phẩy. Hàm này chỉ in ra màn hình, không có kết quả để trả về, nên chỗ kiểu trả về ghi `void`, nghĩa là "không trả gì".

Bạn viết hàm ở trước hay sau `main` đều được. `void main()`, dòng bạn vẫn chép từ bài đầu tiên, cũng là một hàm: tên `main`, không nhận gì, không trả gì. Nó chỉ đặc biệt ở chỗ Java tự gọi nó khi chương trình bắt đầu.

## Lỗi missing return statement khi hàm thiếu return

Thử viết hàm tính phí mà chỉ xử lý trường hợp gửi từ 2 giờ trở xuống:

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

Chữ `int` ở đầu nghĩa là hàm luôn phải trả về một số `int`. Nếu gửi 4 giờ, hàm chạy tới dấu `}` cuối cùng mà không gặp `return` nào. Trình biên dịch chỉ cần thấy có một trường hợp như vậy là báo lỗi, dù ở dưới bạn chỉ gọi `parkingFee(1)`.

## Stack và phạm vi (scope) của biến trong hàm

Hoá đơn 40.000, cộng 5.000 tiền tip. Cả `main` lẫn `addTip` đều có biến tên `bill`. Bấm từng dòng, để ý lúc ngăn `addTip()` hiện ra rồi biến mất. Ngăn đó là vùng nhớ dành cho hàm `addTip`:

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

Mỗi lần một hàm được gọi, máy dành cho nó một ngăn nhớ riêng (stack frame) để chứa tham số và biến của nó. Số 40.000 được chép sang ngăn mới, còn `main` tạm dừng ở dòng đó để chờ kết quả. `bill` trong `addTip` tăng lên 45.000, `bill` của `main` vẫn 40.000, vì đó là hai chỗ khác nhau trong bộ nhớ, chỉ trùng tên. Khi chạy `return`, số 45.000 được trả về cho `main`, còn ngăn của `addTip` bị xoá, kể cả biến `tip` trong đó.

Các ngăn xếp chồng lên nhau, ngăn mới nằm trên cùng, nên vùng nhớ chứa chúng có tên là stack (chồng). Phần code dùng được một biến gọi là phạm vi (scope) của biến đó. Biến tạo trong hàm nào thì chỉ hàm đó dùng được, nhờ vậy hai hàm có thể đặt tên biến giống nhau mà không ảnh hưởng tới nhau.

Dựa vào điều vừa học, bạn thử đoán đoạn dưới in ra bao nhiêu:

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

Hàm có tính ra 45.000, nhưng dòng `addTip(bill);` không gán kết quả vào biến nào nên kết quả bị bỏ đi. Muốn giữ lại thì viết `int total = addTip(bill);`. Java không báo lỗi khi bạn quên, nên nếu thấy giá trị không đổi, hãy kiểm tra dòng gọi hàm trước.

## Tự làm

Viết hàm tính phí giao hàng từ quãng đường và giá trị đơn. Phần nhập và in đã có sẵn, bạn chỉ viết thân hàm.

## Tự kiểm tra

::::deep[Vì sao nên tách đoạn tính phí ra một hàm, dù chương trình vẫn chạy khi viết hết trong `main`?]
Phần tính phí chỉ còn nằm ở một chỗ, nên đổi giá thì sửa một lần. Tên hàm cũng cho biết đoạn code làm gì: đọc `parkingFee(hours)` là hiểu đang tính phí gửi xe. Khi nghi một hàm sai, bạn cũng chạy thử riêng hàm đó được.
::::

::::deep[Chuyện gì xảy ra nếu `main` in biến `tip` được tạo trong `addTip`?]
Không biên dịch được, lỗi `cannot find symbol`. `tip` nằm trong ngăn nhớ của `addTip` nên `main` không dùng được. Muốn `main` có giá trị đó thì hàm phải `return` nó.
::::

::::deep[Một hàm được gọi ba lần thì biến trong hàm có nhớ giá trị từ lần trước không?]
Không. Mỗi lần gọi là một ngăn mới, biến được tạo lại từ đầu. Ngăn của lần trước đã bị xoá khi hàm kết thúc.
::::

## Khi phỏng vấn hỏi

:::interview[Chuyện gì xảy ra trong bộ nhớ khi một hàm được gọi?]{level=junior}
**Máy đặt thêm một ngăn (stack frame) lên stack, chứa tham số và biến cục bộ (biến tạo trong hàm) của lần gọi đó, rồi xoá ngăn khi hàm kết thúc.**

Giá trị truyền vào được chép sang ngăn mới, nên gán lại tham số không làm đổi biến ở nơi gọi. Vì mỗi lần gọi chiếm một ngăn, một hàm cứ tự gọi lại chính nó mà không dừng sẽ làm đầy stack, và chương trình dừng với lỗi `StackOverflowError`.
:::
