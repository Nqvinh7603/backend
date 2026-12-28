---
title: Biến và kiểu dữ liệu
goal: Cho máy nhớ một giá trị, thay đổi nó, và chọn đúng kiểu cho từng loại thông tin.
minutes: 15
---

Ví có 200.000 đồng, bạn ăn trưa hết 45.000, rồi uống cà phê hết 30.000. Muốn biết còn bao nhiêu sau mỗi lần tiêu, máy phải nhớ được số tiền còn lại. `IO.println` chỉ in ra chứ không nhớ gì.

## Nói dễ hiểu

**Biến** (variable) là một chỗ trong bộ nhớ có đặt tên, giữ một giá trị để dùng lại. **Kiểu dữ liệu** (data type) cho biết chỗ đó giữ loại giá trị nào: số nguyên, số thập phân hay chữ.

Biến giống cái hộp dán nhãn: bạn tìm theo nhãn và thay được thứ bên trong. Mỗi biến chỉ giữ một giá trị, cho giá trị mới vào thì giá trị cũ mất.

## Viết thử

```java run
void main() {
    String note = "Phở sáng";
    int amount = 45_000;
    double rating = 4.5;
    boolean paidInCash = true;

    IO.println(note);
    IO.println(amount);
    IO.println(rating);
    IO.println(paidInCash);
}
```

```output
Phở sáng
45000
4.5
true
```

Đọc dòng `int amount = 45_000;` từ trái sang: kiểu `int`, tên `amount`, rồi giá trị ban đầu. Dấu gạch dưới chỉ để dễ đọc. Khi in, `amount` không có ngoặc kép, nên máy in giá trị nằm trong biến.

| Kiểu | Giữ gì | Ví dụ |
| --- | --- | --- |
| `int` | Số nguyên, từ khoảng âm 2,1 tỷ tới 2,1 tỷ | `45_000` |
| `long` | Số nguyên lớn hơn nhiều; vượt khoảng của `int` thì thêm `L` ở cuối | `3_500_000_000L` |
| `double` | Số thập phân, viết bằng dấu chấm | `4.5` |
| `boolean` | Đúng hoặc sai | `true`, `false` |
| `String` | Chữ, đặt trong ngoặc kép | `"Phở sáng"` |

Tên biến viết liền, bắt đầu bằng chữ thường, từ thứ hai trở đi viết hoa chữ đầu: `paidInCash`. Lộ trình này đặt tên bằng tiếng Anh, như phần lớn code ở công ty.

Bạn cũng sẽ gặp `var amount = 45_000;`: trình biên dịch tự suy ra kiểu từ vế phải, và kiểu đó không đổi được nữa.

## Bên trong máy

Bộ nhớ chỉ chứa các **bit**, mỗi bit là 0 hoặc 1. Cùng một dãy bit có thể là một con số, cũng có thể là vài chữ cái. Kiểu dữ liệu cho biết hai điều:

- **Dùng bao nhiêu bit và đọc chúng ra sao.** `int` dùng 32 bit, `long` và `double` dùng 64 bit. 32 bit chỉ tạo được khoảng 4,3 tỷ dãy khác nhau, chia cho cả số âm và số dương, nên `int` dừng ở khoảng 2,1 tỷ.
- **Được làm gì với giá trị đó.** Hai số `int` trừ được cho nhau, hai `String` thì không. Nhờ biết kiểu, trình biên dịch chặn việc vô nghĩa trước khi chương trình chạy.

Dấu `=` cũng khác trong toán. Nó không nói "hai bên bằng nhau", nó là lệnh **gán** (assign): tính vế phải trước, rồi cất kết quả vào biến ở vế trái. Bấm từng dòng để xem.

```java trace
void main() {
    int balance = 200_000;
    balance = balance - 45_000;
    int afterLunch = balance;
    balance = balance - 30_000;
    IO.println(balance);
    IO.println(afterLunch);
}
```

```output
125000
155000
```

- `balance = balance - 45_000` vô lý trong toán. Trong Java, nó lấy số cũ trừ 45.000 rồi cất số mới vào đúng chỗ đó. Dòng này không ghi `int` nữa, vì có kiểu ở đầu nghĩa là tạo thêm biến mới.
- `afterLunch` vẫn là 155000 dù `balance` đổi sau đó. Lệnh gán chép con số lúc ấy, không buộc hai biến vào nhau.

## Chỗ hay sai

**Viết số tiền bằng dấu chấm như trên giấy.** Trong Java, dấu chấm bắt đầu phần thập phân, nên `45.000` là số 45:

```java fails
void main() {
    int amount = 45.000;
}
```

```output
error: incompatible types: possible lossy conversion from double to int
```

Đổi từ `double` sang `int` có thể làm mất phần thập phân, nên Java không tự làm. Hãy viết `45_000`.

**Tưởng `double` luôn chính xác.**

```java run
void main() {
    IO.println(0.1 + 0.2);
}
```

```output
0.30000000000000004
```

Viết bằng các bit 0 và 1 thì 0.1 dài vô tận, giống 1/3 = 0,333…, nên máy chỉ giữ số gần nhất. Vì vậy đừng dùng `double` cho tiền: tiền đồng dùng `int` hoặc `long`, chặng 2 có bài riêng về tiền.

## Tự làm

Tính tiền phải trả của một đơn hàng: tiền hàng cộng phí ship, trừ mã giảm giá. Phần đọc dữ liệu đã viết sẵn.

## Tự kiểm tra

::::deep[Sau ba lệnh `int a = 5;`, `int b = a;`, `a = 8;`, biến `b` bằng mấy?]
Bằng 5. Lệnh thứ hai chép số 5 sang `b`, đổi `a` sau đó không ảnh hưởng tới `b`.
::::

::::deep[Vì sao `int price = "45000";` bị từ chối, dù trong ngoặc kép toàn chữ số?]
Có ngoặc kép thì đó là `String`, một dãy ký tự, không phải con số. Bài sau dạy cách đổi chữ thành số.
::::

::::deep[Căn hộ giá 3,5 tỷ đồng. Vì sao không lưu bằng `int` được?]
32 bit của `int` chỉ chứa được tới 2.147.483.647. Phải dùng `long` và viết `3_500_000_000L`.
::::

## Khi phỏng vấn hỏi

:::interview[int, long và double khác nhau thế nào, bạn chọn ra sao?]{level=junior}
**`int` và `long` giữ số nguyên chính xác, khác nhau ở khoảng giá trị; `double` giữ số thập phân nhưng nhiều số chỉ gần đúng.**

Đếm món hàng thì `int` là đủ. Số có thể vượt 2,1 tỷ, như doanh thu tính bằng đồng, thì dùng `long`. Cân nặng, nhiệt độ hợp với `double`. Tiền thì không, vì sai số nhỏ cộng dồn lại thành lệch sổ.
:::
