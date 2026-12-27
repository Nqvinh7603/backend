---
title: Vòng lặp for
goal: Cho máy lặp lại một việc đúng số lần bạn muốn.
minutes: 12
---

Bạn cần in lời nhắc uống nước cho 5 giờ liền. Chép dòng `IO.println` năm lần thì vẫn được. Đổi thành 100 giờ thì không ai muốn chép nữa, và nếu câu nhắc có lỗi chính tả, bạn phải sửa đủ 100 chỗ.

## Nói dễ hiểu

**Vòng lặp** (loop) bảo máy chạy lại cùng một đoạn code nhiều lần. `for` là loại vòng lặp dùng khi bạn **đếm được** số lần cần lặp.

Hình dung bạn chạy bộ 5 vòng sân. Trước khi chạy, bạn nhẩm "đang ở vòng 1". Đầu mỗi vòng, bạn tự hỏi "còn trong 5 vòng không". Chạy xong một vòng, bạn cộng thêm 1. Ba việc đó chính là ba phần của `for`.

## Viết thử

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

Trong cặp ngoặc tròn có ba phần, cách nhau bằng dấu chấm phẩy:

| Phần | Nghĩa | Chạy lúc nào |
| --- | --- | --- |
| `int hour = 1` | Tạo biến đếm, bắt đầu từ 1 | Một lần, trước vòng đầu tiên |
| `hour <= 5` | Còn đúng thì lặp tiếp | Trước **mỗi** vòng |
| `hour++` | Cộng 1 vào `hour`, viết gọn của `hour = hour + 1` | Sau **mỗi** vòng |

Đoạn nằm trong cặp ngoặc nhọn `{ }` gọi là **thân vòng lặp**. Đó là phần được chạy lại.

## Bên trong máy

Máy không "biết trước" là sẽ lặp 5 lần. Nó chỉ làm từng bước: hỏi điều kiện, chạy thân, cộng biến đếm, rồi quay lại hỏi. Bấm từng dòng để xem `i` và `total` đổi ra sao khi cộng 1 + 2 + 3.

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

Có hai điều đáng để ý:

- Dòng `for` được ghé lại **4 lần**, dù thân chỉ chạy 3 lần. Lần thứ tư `i` đã là 4, điều kiện `4 <= 3` sai nên máy đi tiếp xuống dưới.
- Ra khỏi vòng lặp thì `i` biến mất. Biến tạo trong ngoặc của `for` chỉ sống trong vòng lặp đó. `total` tạo ở ngoài nên vẫn còn.

## Chỗ hay sai

**Lệch một vòng.** Muốn in 1 đến 5 mà viết `<` thay cho `<=`:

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

Khi `i` bằng 5, điều kiện `5 < 5` sai nên số 5 không được in. Gặp vòng lặp thiếu hoặc thừa một lần, hãy thử tay với giá trị cuối cùng.

**Dùng biến đếm ở ngoài vòng lặp.** Máy từ chối ngay lúc biên dịch:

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

`cannot find symbol` nghĩa là "không tìm thấy cái tên này". Cần dùng giá trị sau vòng lặp thì tạo biến ở **trước** `for`.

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
