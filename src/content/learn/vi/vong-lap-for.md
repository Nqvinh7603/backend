---
title: Vòng lặp for
goal: Cho máy lặp lại một việc đúng số lần bạn muốn.
minutes: 12
---

Để in lời nhắc uống nước cho 5 giờ làm việc, bạn có thể chép dòng `IO.println` năm lần rồi sửa con số ở mỗi dòng. Với cả tuần 40 giờ, bạn phải chép 40 lần. Nếu sau đó phát hiện câu nhắc viết sai chính tả, bạn phải sửa đủ 40 chỗ.

## Cú pháp vòng lặp for có ba phần trong ngoặc tròn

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

`for` bảo máy chạy đoạn code trong cặp `{ }` nhiều lần. Việc chạy đi chạy lại như vậy gọi là vòng lặp (loop), còn đoạn được chạy lại gọi là thân vòng lặp. Muốn nhắc 40 giờ thì đổi số 5 thành 40. Câu nhắc sai chính tả cũng chỉ còn một chỗ để sửa.

Trong ngoặc tròn có ba phần, cách nhau bằng dấu chấm phẩy. Phần đầu, `int hour = 1`, tạo biến đếm và cho nó giá trị 1. Phần này chỉ chạy một lần, trước khi lặp. Phần giữa, `hour <= 5`, là điều kiện. Máy kiểm tra nó trước mỗi vòng: đúng thì chạy thân vòng lặp, sai thì dừng. Phần cuối, `hour++`, chạy sau mỗi vòng và tăng biến đếm thêm 1. Nó là cách viết gọn của `hour = hour + 1`.

Dấu so sánh ở phần giữa rất dễ viết nhầm. Đoạn dưới đây muốn in từ 1 đến 5 nhưng viết `<` thay cho `<=`:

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

Số 5 không được in ra. Khi `i` bằng 5, máy kiểm tra `5 < 5`, thấy sai, nên dừng trước khi in. Khi một vòng lặp chạy thừa hoặc thiếu một lần, hãy thay giá trị cuối cùng của biến đếm vào điều kiện như vậy để tìm ra chỗ sai. Lập trình viên thường đặt tên biến đếm là `i`, nên từ đây bạn sẽ gặp tên này nhiều.

## Biến đếm của for tăng sau mỗi vòng và mất khi lặp xong

Máy không tính trước số lần lặp. Nó kiểm tra điều kiện, chạy thân, tăng biến đếm, rồi quay lại kiểm tra điều kiện. Đoạn này cộng 1 + 2 + 3. Bạn bấm chạy từng dòng và theo dõi giá trị của `i` và `total`:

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

Máy kiểm tra điều kiện ở dòng `for` bốn lần, dù thân chỉ chạy ba lần. Ở lần thứ tư, `i` là 4, điều kiện `4 <= 3` sai nên máy thoát vòng lặp và chạy dòng phía dưới. Phải có lần kiểm tra cuối này thì máy mới biết cần dừng.

Bấm thêm một bước nữa thì `i` biến mất khỏi khung hiển thị biến, còn `total` vẫn ở đó. Biến tạo trong ngoặc của `for` chỉ dùng được trong vòng lặp đó. Nếu dùng nó ở ngoài, chương trình không biên dịch được:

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

Lỗi `cannot find symbol` nghĩa là Java không tìm thấy tên này. Ở bài đầu tiên, bạn gặp lỗi này vì gõ sai chữ hoa chữ thường. Lần này tên viết đúng, nhưng biến `i` không còn tồn tại sau vòng lặp. Giá trị nào cần dùng sau vòng lặp thì tạo biến ở trước `for`, như `total`.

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
