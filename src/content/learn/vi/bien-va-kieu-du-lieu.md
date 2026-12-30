---
title: Biến và kiểu dữ liệu
goal: Cho máy nhớ một giá trị, thay đổi nó, và chọn đúng kiểu cho từng loại thông tin.
minutes: 15
---

Sáng nay trong ví Lan có 200.000 đồng. Bữa trưa hết 45.000, ly cà phê sau đó 30.000. Muốn trừ tiếp lần thứ hai, máy phải nhớ kết quả của lần thứ nhất, mà `IO.println` chỉ in ra màn hình chứ không lưu lại.

## Khai báo biến và gán giá trị

**Biến là một chỗ nhớ có tên. Dấu `=` tính xong vế phải rồi lưu kết quả vào biến ở vế trái.**

Bấm chạy từng dòng và nhìn các con số bên cạnh đổi theo:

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

| Dòng | Máy làm gì |
| --- | --- |
| `int balance = 200_000` | Dành một chỗ nhớ cho số nguyên (`int`), đặt tên `balance`, lưu 200.000 vào đó |
| `balance = balance - 45_000` | Tính ra 155.000, lưu vào đúng chỗ đó, số 200.000 bị thay mất |
| `int afterLunch = balance` | Chép số 155.000 sang một biến mới |
| `balance = balance - 30_000` | `balance` còn 125.000, `afterLunch` vẫn là 155.000 vì hai biến không nối với nhau |

Chỗ nhớ có tên gọi là biến (variable), lưu giá trị vào biến gọi là gán (assign). Dòng thứ hai không có `int` ở đầu, vì viết `int` là tạo thêm biến mới. Dấu gạch dưới trong `200_000` chỉ để dễ đọc, máy bỏ qua.

## Dùng String, int, double và boolean

**Từ đứng trước tên biến là kiểu dữ liệu (data type), nó cho biết biến giữ loại thông tin nào.**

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

| Kiểu | Giữ gì |
| --- | --- |
| `String` | Chữ, luôn nằm trong ngoặc kép |
| `int` | Số nguyên |
| `double` | Số thập phân |
| `boolean` | `true` là đúng, `false` là sai |

- Tên biến viết liền, chữ đầu viết thường, mỗi từ sau viết hoa chữ cái đầu: `paidInCash`. Các bài đặt tên bằng tiếng Anh, như phần lớn code ở công ty.
- `var amount = 45_000;`: trình biên dịch (chương trình dịch code Java cho máy chạy) nhìn vế phải để biết biến là `int`. Từ đó kiểu của biến không đổi được.

Viết giá tiền có dấu chấm như trên bảng giá thì máy không nhận:

```java fails
void main() {
    int amount = 45.000;
}
```

```output
error: incompatible types: possible lossy conversion from double to int
```

Trong Java, dấu chấm mở đầu phần thập phân, nên `45.000` là số `double` bốn mươi lăm phẩy không. Đổi sang `int` có thể mất phần sau dấu chấm nên Java báo lỗi. Hãy viết `45_000` hoặc `45000`.

## Chọn int, long hay double theo giới hạn của từng kiểu

**Số nguyên tới khoảng 2,1 tỷ dùng `int`, lớn hơn dùng `long`. Tiền đồng không dùng `double`.**

| Kiểu | Số bit | Giới hạn |
| --- | --- | --- |
| `int` | 32 | Lớn nhất khoảng 2,1 tỷ |
| `long` | 64 | Dùng cho số `int` không chứa nổi, viết thêm `L` ở cuối: `3_500_000_000L` |
| `double` | 64 | Nhiều số thập phân chỉ lưu được gần đúng |

Bộ nhớ chỉ gồm các bit, mỗi bit là 0 hoặc 1. Kiểu dữ liệu cho máy biết phải lấy bao nhiêu bit và đọc chúng thế nào. Nhờ biết kiểu, trình biên dịch cũng báo lỗi được những phép tính vô nghĩa, như lấy hai `String` trừ nhau.

```java run
void main() {
    IO.println(0.1 + 0.2);
}
```

```output
0.30000000000000004
```

Ở hệ nhị phân (chỉ dùng chữ số 0 và 1), số 0.1 dài vô tận, nên máy phải giữ số gần nhất. Sai số này không đáng kể với điểm chấm món ăn, nhưng cộng dồn thì làm sai tổng tiền. Chặng 2 có một bài riêng về tiền.

## Tự làm

Tính tiền phải trả của một đơn hàng: tiền hàng cộng phí ship, trừ mã giảm giá. Phần đọc dữ liệu đã viết sẵn, bạn viết phần tính và in.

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

Đếm món hàng thì `int` là đủ. Số có thể vượt 2,1 tỷ, như doanh thu tính bằng đồng, thì dùng `long`. Cân nặng, nhiệt độ hợp với `double`. Tiền thì không dùng `double`, vì sai số nhỏ cộng dồn lại làm tổng bị sai.
:::
