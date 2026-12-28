---
title: Biến và kiểu dữ liệu
goal: Cho máy nhớ một giá trị, thay đổi nó, và chọn đúng kiểu cho từng loại thông tin.
minutes: 15
---

Sáng nay trong ví Lan có 200.000 đồng. Bữa trưa hết 45.000, ly cà phê sau đó 30.000. Lan muốn biết ăn trưa xong còn bao nhiêu, uống cà phê xong còn bao nhiêu. Muốn trừ tiếp lần thứ hai, máy phải nhớ kết quả của lần thứ nhất, mà `IO.println` chỉ in ra màn hình chứ không lưu lại.

## Khai báo biến và gán giá trị

Chương trình dưới đây lưu số tiền còn lại sau mỗi lần trừ. Bấm chạy từng dòng và nhìn các con số bên cạnh đổi theo:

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

`int balance = 200_000;` yêu cầu máy dành một chỗ trong bộ nhớ, đặt tên là `balance`, rồi lưu số 200.000 vào đó. Chỗ nhớ có tên như vậy gọi là biến (variable). Chữ `int` nói chỗ này dành cho số nguyên. Dấu gạch dưới trong `200_000` chỉ để người đọc dễ nhìn, máy bỏ qua.

Dòng tiếp theo, `balance = balance - 45_000`, nếu đọc như phương trình toán thì vô lý. Trong Java, dấu `=` là một lệnh: tính xong vế phải, rồi lưu kết quả vào biến ở vế trái. Việc đó gọi là gán (assign). Máy lấy 200.000 trừ 45.000, lưu 155.000 vào đúng chỗ đó, và số 200.000 bị thay mất, vì mỗi biến chỉ giữ một giá trị. Dòng này không có `int` ở đầu, vì viết `int` nghĩa là tạo thêm một biến mới.

Giờ xem `afterLunch`. Nó được gán bằng `balance` lúc `balance` đang là 155.000. Sau đó `balance` giảm xuống 125.000 mà `afterLunch` vẫn là 155.000, vì lệnh gán chỉ chép con số sang, hai biến không nối với nhau.

## Dùng String, int, double và boolean

Sổ chi tiêu cần nhiều hơn một con số. Một khoản chi còn có tên món, có điểm chấm ngon dở, có trả tiền mặt hay không:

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

Từ đứng trước tên biến cho biết nó giữ loại thông tin nào, gọi là kiểu dữ liệu (data type). `String` là chữ, luôn nằm trong ngoặc kép. `double` là số thập phân. `boolean` chỉ có hai giá trị, `true` là đúng và `false` là sai.

Tên biến viết liền, chữ đầu viết thường, từ thứ hai trở đi viết hoa chữ cái đầu, như `paidInCash`. Các bài đặt tên bằng tiếng Anh, như phần lớn code ở công ty.

Đọc code của người khác bạn sẽ gặp `var amount = 45_000;`. Khi thấy `var`, trình biên dịch (chương trình dịch code Java cho máy chạy) nhìn vế phải để biết biến này là `int`. Từ đó kiểu của biến cố định, không đổi được.

Giá tiền mà viết như trên bảng giá, có dấu chấm, thì máy không nhận:

```java fails
void main() {
    int amount = 45.000;
}
```

```output
error: incompatible types: possible lossy conversion from double to int
```

Trong Java, dấu chấm mở đầu phần thập phân, nên `45.000` là bốn mươi lăm phẩy không, một số `double`. Đổi từ `double` sang `int` có thể mất phần sau dấu chấm, nên Java không tự đổi mà báo lỗi. Viết `45_000` hoặc `45000` là đúng.

## Chọn int, long hay double theo giới hạn của từng kiểu

Bộ nhớ của máy chỉ gồm các bit, mỗi bit là 0 hoặc 1. Nhìn riêng một dãy bit thì không biết đó là con số hay mấy chữ cái. Kiểu dữ liệu cho máy biết phải lấy bao nhiêu bit và đọc chúng thế nào. Nhờ biết kiểu, trình biên dịch cũng báo lỗi được những phép tính vô nghĩa, như lấy hai `String` trừ nhau.

Một `int` dùng 32 bit. 32 bit tạo được khoảng 4,3 tỷ dãy khác nhau, một nửa dành cho số âm, nên số lớn nhất của `int` là khoảng 2,1 tỷ. Số lớn hơn thì dùng `long`, 64 bit, và viết thêm chữ `L` ở cuối: `3_500_000_000L`.

`double` cũng dùng 64 bit, nhưng nhiều số thập phân chỉ lưu được gần đúng. Cộng thử hai số nhỏ:

```java run
void main() {
    IO.println(0.1 + 0.2);
}
```

```output
0.30000000000000004
```

Số 0.1 viết ở hệ nhị phân (chỉ dùng chữ số 0 và 1) thì dài vô tận, giống như 1/3 viết ra là 0,333… Máy phải cắt ở đâu đó và giữ số gần nhất. Với điểm chấm món ăn thì sai số này không đáng kể. Với tiền thì sai số nhỏ cộng dồn lại làm tổng bị sai, nên tiền đồng hãy dùng `int` hoặc `long`. Chặng 2 có hẳn một bài về tiền.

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
