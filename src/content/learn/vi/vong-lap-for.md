---
title: Vòng lặp for
goal: Cho máy lặp lại một việc đúng số lần bạn muốn.
minutes: 12
---

In lời nhắc uống nước cho 5 giờ làm việc thì chép dòng `IO.println` năm lần, sửa con số ở mỗi dòng, cũng xong. Cả tuần 40 giờ thì chép 40 lần. Chép xong mới thấy câu nhắc viết sai chính tả, vậy là sửa đủ 40 chỗ.

## Một dòng code cho năm lần nhắc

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

`for` bảo máy chạy lại đoạn nằm trong cặp `{ }`. Việc chạy đi chạy lại như vậy gọi là vòng lặp (loop), còn đoạn được chạy lại gọi là thân vòng lặp. Muốn nhắc 40 giờ thì đổi số 5 thành 40. Câu nhắc sai chính tả cũng chỉ còn một chỗ để sửa.

Trong ngoặc tròn có ba phần, cách nhau bằng dấu chấm phẩy. Đọc chúng như lúc bạn chạy bộ quanh sân. `int hour = 1` là câu nhẩm trước khi xuất phát, "đang ở vòng 1", chỉ nói một lần. `hour <= 5` là câu tự hỏi trước mỗi vòng, "còn trong 5 vòng không", còn đúng thì chạy tiếp. `hour++` là lúc xong một vòng thì đếm thêm một. Nó là cách viết gọn của `hour = hour + 1`.

Dấu so sánh ở phần giữa rất dễ viết lệch. Bỏ mất dấu `=`:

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

Số 5 biến mất. Khi `i` bằng 5, máy hỏi `5 < 5`, sai, nên dừng trước khi in. Vòng lặp nào chạy thừa hoặc thiếu một lần thì cứ lấy giá trị cuối cùng ra thử tay như vậy là lộ ngay. Code trong nghề hay đặt tên biến đếm là `i`, nên từ đây bạn sẽ gặp nó nhiều.

## Đi theo biến đếm

Máy không hề biết trước nó sẽ lặp mấy lần. Nó hỏi, chạy thân, đếm thêm một, rồi quay lại hỏi. Đoạn này cộng 1 + 2 + 3, bạn bấm từng dòng và nhìn `i` với `total`:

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

Đếm thử số lần máy ghé dòng `for`: bốn lần, dù thân chỉ chạy ba. Lần thứ tư `i` đã là 4, câu hỏi `4 <= 3` sai nên máy đi tiếp xuống dưới. Lần hỏi cuối đó là cách duy nhất để nó biết mình xong việc.

Đi thêm một bước nữa thì `i` biến mất khỏi khung bên cạnh, còn `total` vẫn ở đó. Biến tạo trong ngoặc của `for` chỉ sống trong vòng lặp ấy. Gọi tên nó ở ngoài thì máy từ chối:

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

Lại là `cannot find symbol`, không tìm thấy cái tên này. Bài đầu tiên gặp câu này vì gõ sai chữ hoa chữ thường, lần này tên đúng nhưng biến đã hết đời. Giá trị nào cần dùng sau vòng lặp thì tạo biến ở trước `for`, như `total`.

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
