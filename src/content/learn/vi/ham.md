---
title: Hàm
goal: Đặt tên cho một đoạn code, đưa dữ liệu vào và nhận kết quả ra.
minutes: 15
---

Trong chương trình của bãi xe chú Tư, cách tính phí nằm ở ba chỗ: lúc báo giá, lúc in vé, lúc cộng doanh thu. Hôm tăng giá, người sửa code quên mất chỗ thứ ba. Kết quả là giá in trên vé khác với giá ghi trong sổ.

## Viết hàm có tham số và giá trị trả về

**Hàm (method) là một đoạn code có tên. Viết cách tính phí một lần, chỗ nào cần thì gọi tên nó.**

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

Đọc dòng `int parkingFee(int hours)` từ trái sang:

| Phần | Nghĩa |
| --- | --- |
| `int` | Hàm trả về một số `int` |
| `parkingFee` | Tên hàm |
| `int hours` | Tham số (parameter), dữ liệu hàm cần nhận vào. Gọi `parkingFee(4)` thì `hours` bằng 4 |

- `return` trả kết quả về chỗ gọi, và hàm kết thúc ngay tại đó, nên không cần viết `else`.
- `printTicket` có hai tham số, cách nhau bằng dấu phẩy. Nó không có kết quả để trả về nên ghi `void`.

Viết hàm trước hay sau `main` đều được. `void main()` cũng là một hàm, được Java tự gọi khi chương trình bắt đầu.

## Lỗi missing return statement khi hàm thiếu return

**Hàm khai báo trả về `int` thì trường hợp nào cũng phải chạy tới một `return`.**

Hàm dưới đây chỉ xử lý trường hợp gửi từ 2 giờ trở xuống:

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

Gửi 4 giờ thì hàm chạy tới dấu `}` cuối cùng mà không gặp `return`. Có một trường hợp như vậy là trình biên dịch báo lỗi, dù bạn chỉ gọi `parkingFee(1)`.

## Stack và phạm vi (scope) của biến trong hàm

**Mỗi lần gọi, hàm có một ngăn nhớ riêng, nên hai biến trùng tên ở hai hàm không ảnh hưởng nhau.**

Hoá đơn 40.000, cộng 5.000 tiền tip. Bấm từng dòng, để ý lúc ngăn `addTip()` hiện ra rồi biến mất:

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

1. Lúc gọi `addTip`, máy tạo một ngăn nhớ (stack frame) chứa tham số và biến của nó. Số 40.000 được chép sang, `main` tạm dừng để chờ.
2. `bill` trong `addTip` tăng lên 45.000, `bill` của `main` vẫn 40.000.
3. Khi `return`, số 45.000 về `main`. Ngăn của `addTip` bị xoá, kể cả biến `tip`.

Các ngăn xếp chồng lên nhau nên vùng nhớ này tên là stack (chồng). Phần code dùng được một biến gọi là phạm vi (scope) của nó: biến tạo trong hàm nào thì chỉ hàm đó dùng được.

Bạn thử đoán đoạn dưới in ra bao nhiêu:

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

Dòng `addTip(bill);` không gán kết quả vào biến nào nên 45.000 bị bỏ đi, và Java không báo lỗi. Muốn giữ lại thì viết `int total = addTip(bill);`.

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
