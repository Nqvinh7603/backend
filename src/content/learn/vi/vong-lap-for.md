---
title: Vòng lặp for
goal: Cho máy lặp lại một việc đúng số lần bạn muốn.
minutes: 12
---

Để in lời nhắc uống nước cho 5 giờ làm việc, bạn có thể chép dòng `IO.println` năm lần. Với cả tuần 40 giờ, bạn phải chép 40 lần, và câu nhắc sai chính tả thì phải sửa đủ 40 chỗ.

## Cú pháp vòng lặp for có ba phần trong ngoặc tròn

**`for` chạy đoạn code trong `{ }` nhiều lần. Ba phần trong ngoặc tròn cho biết bắt đầu từ đâu, khi nào dừng và mỗi vòng tăng bao nhiêu.**

```java run
void main() {
    for (int hour = 1; hour <= 5; hour++) {
        IO.println("Giờ thứ " + hour + ": uống một cốc nước");
    }
    IO.println("Xong");
}
```

```output
Giờ thứ 1: uống một cốc nước
Giờ thứ 2: uống một cốc nước
Giờ thứ 3: uống một cốc nước
Giờ thứ 4: uống một cốc nước
Giờ thứ 5: uống một cốc nước
Xong
```

Chạy đi chạy lại như vậy gọi là vòng lặp (loop), đoạn được chạy lại gọi là thân vòng lặp.

| Phần | Việc | Chạy lúc nào |
| --- | --- | --- |
| `int hour = 1` | Tạo biến đếm, giá trị 1 | Một lần, trước khi lặp |
| `hour <= 5` | Điều kiện: đúng thì chạy thân, sai thì dừng | Trước mỗi vòng |
| `hour++` | Tăng biến đếm thêm 1, viết gọn của `hour = hour + 1` | Sau mỗi vòng |

Dấu so sánh rất dễ viết nhầm. Đoạn này muốn in từ 1 đến 5 nhưng viết `<` thay cho `<=`. Tên `i` là tên hay đặt cho biến đếm:

```java run
void main() {
    for (int i = 1; i < 5; i++) {
        IO.println(i);
    }
}
```

```output
1
2
3
4
```

Khi `i` bằng 5, `5 < 5` sai nên máy dừng trước khi in. Vòng lặp chạy thừa hoặc thiếu một lần thì hãy thay giá trị cuối của biến đếm vào điều kiện như vậy để tìm chỗ sai.

## Biến đếm của for tăng sau mỗi vòng và mất khi lặp xong

**Máy kiểm tra điều kiện trước mỗi vòng, không tính trước số lần lặp. Biến đếm chỉ dùng được trong vòng lặp đó.**

Đoạn này cộng 1 + 2 + 3. Bấm chạy từng dòng và theo dõi `i` và `total`:

```java trace
void main() {
    int total = 0;
    for (int i = 1; i <= 3; i++) {
        total = total + i;
    }
    IO.println("Tổng: " + total);
}
```

```output
Tổng: 6
```

Thân chạy ba lần nhưng điều kiện được kiểm tra bốn lần. Ở lần thứ tư, `i` là 4, `4 <= 3` sai, nhờ vậy máy mới biết cần dừng.

Sau đó `i` biến mất khỏi khung hiển thị biến, còn `total` vẫn ở đó. Dùng `i` ở ngoài vòng lặp thì chương trình không biên dịch được:

```java fails
void main() {
    for (int i = 1; i <= 3; i++) {
        IO.println(i);
    }
    IO.println(i);
}
```

```output
error: cannot find symbol
symbol:   variable i
```

`cannot find symbol` nghĩa là Java không tìm thấy tên này, ở đây vì `i` không còn tồn tại. Giá trị nào cần dùng sau vòng lặp thì tạo biến ở trước `for`, như `total`.

## Tự làm

In bảng cửu chương của một số do người dùng nhập. Bạn chỉ cần một vòng `for` và một phép nhân.

## Tự kiểm tra

::::deep[Vòng lặp `for (int i = 0; i < 4; i++)` chạy thân mấy lần, `i` nhận những giá trị nào?]
4 lần, với `i` là 0, 1, 2, 3. Bắt đầu từ 0 và dùng `<` thì số lần chạy đúng bằng con số bên phải.
::::

::::deep[Chuyện gì xảy ra nếu bạn quên `i++`?]
`i` giữ nguyên giá trị ban đầu, điều kiện luôn đúng, chương trình lặp mãi không dừng. Máy chấm sẽ báo quá thời gian.
::::

::::deep[Vì sao `total` phải tạo ở trước vòng lặp?]
Nếu tạo trong thân, mỗi vòng lại có một `total` mới bằng 0, và nó mất đi khi vòng đó kết thúc. Tạo ở ngoài thì các vòng cùng cộng vào một biến.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào dùng for, khi nào dùng while?]{level=junior}
**Dùng `for` khi biết số lần lặp, dùng `while` khi chỉ biết điều kiện để dừng.**

Duyệt 10 khoản chi thì biết trước là 10 lần, nên dùng `for`. Hỏi lại mật khẩu tới khi nhập đúng thì không biết trước bao nhiêu lần, nên dùng `while`. Hai loại viết thay nhau được, chọn loại nào để người đọc hiểu ý bạn nhanh hơn.
:::
