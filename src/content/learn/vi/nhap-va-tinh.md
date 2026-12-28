---
title: Nhập dữ liệu và tính toán
goal: Đọc thứ người dùng gõ vào, đổi thành số, rồi tính ra kết quả đúng.
minutes: 15
---

Các chương trình trước chỉ biết những con số viết sẵn trong code. Muốn tính hoá đơn khác, bạn phải sửa code. Chương trình dùng được thật phải hỏi người dùng, rồi tính trên thứ họ gõ vào.

## Nói dễ hiểu

**Đầu vào** (input) là dữ liệu chương trình nhận từ bên ngoài, ở đây là dòng chữ người dùng gõ. Máy luôn nhận nó dưới dạng chữ. Muốn cộng trừ nhân chia, bạn phải đổi chữ thành số trước.

Giống lúc bạn ghi số điện thoại ra giấy: đó là các chữ số đứng cạnh nhau, không ai đem đi cộng.

## Viết thử

Người dùng gõ lần lượt `Trà đào`, `25000` và `3`. Khung kết quả chỉ có phần chương trình in ra.

```java run stdin="Trà đào\n25000\n3"
void main() {
    IO.println("Tên món?");
    String item = IO.readln();
    IO.println("Giá một ly?");
    int price = Integer.parseInt(IO.readln());
    IO.println("Mấy ly?");
    int quantity = Integer.parseInt(IO.readln());

    int total = price * quantity;
    IO.println(item + ": " + total + " đồng");
}
```

```output
Tên món?
Giá một ly?
Mấy ly?
Trà đào: 75000 đồng
```

- `IO.readln()` đợi người dùng gõ một dòng rồi nhấn Enter, và đưa lại dòng đó dưới dạng `String`.
- `Integer.parseInt(…)` nhận chữ, đưa lại số `int`. Máy làm phần trong ngoặc trước: đọc xong một dòng rồi mới đổi. Với `long` thì dùng `Long.parseLong(…)`.
- Dấu `+` giữa hai số là cộng. Có `String` ở một bên thì nó **nối** hai bên thành một dòng chữ.

| Phép tính | Nghĩa | Ví dụ | Kết quả |
| --- | --- | --- | --- |
| `+` `-` `*` | Cộng, trừ, nhân | `7 * 2` | `14` |
| `/` | Chia; hai bên đều là số nguyên thì bỏ phần thập phân | `7 / 2` | `3` |
| `%` | Số dư của phép chia | `7 % 2` | `1` |

Nhân, chia và `%` làm trước cộng, trừ. Cùng hạng thì từ trái sang phải. Muốn đổi thứ tự thì dùng ngoặc tròn.

## Bên trong máy

Chia 100.000 đồng cho 3 người. Người dùng gõ `100000`. Bấm từng dòng và để ý: `text` có ngoặc kép, `total` thì không.

```java trace stdin="100000"
void main() {
    String text = IO.readln();
    int total = Integer.parseInt(text);
    int people = 3;
    int each = total / people;
    int left = total % people;
    IO.println("Mỗi người " + each + ", còn dư " + left);
}
```

```output
Mỗi người 33333, còn dư 1
```

- `text` là sáu ký tự. Trong bộ nhớ, mỗi ký tự là một mã số riêng, ví dụ ký tự `1` có mã 49. `parseInt` đi qua từng chữ số và tính ra con số thật.
- `int` không có chỗ cho phần thập phân. Vì vậy `/` giữa hai số nguyên bỏ hẳn phần đó, **không làm tròn**. Phần dư lấy bằng `%`: 33333 × 3 + 1 = 100000.

Phép tính vượt giới hạn của `int` cho ra kết quả lạ. Hai căn hộ, mỗi căn 1,5 tỷ đồng:

```java run
void main() {
    int price = 1_500_000_000;
    IO.println(price + price);
}
```

```output
-1294967296
```

Kết quả đúng là 3 tỷ, nhưng `int` không chứa nổi. Qua số lớn nhất, nó vòng lại từ số âm nhỏ nhất, như đồng hồ cây số chạy hết số thì quay về đầu. Đây là **tràn số** (overflow), và Java không báo gì cả. Số có thể lớn thì dùng `long` ngay từ đầu.

## Chỗ hay sai

**Nối chữ khi muốn cộng.** Máy đi từ trái sang phải:

```java run
void main() {
    IO.println("Tổng: " + 2 + 3);
    IO.println("Tổng: " + (2 + 3));
}
```

```output
Tổng: 23
Tổng: 5
```

Ở dòng đầu, `"Tổng: "` nối với 2 thành chữ, rồi chữ đó nối tiếp với 3. Ngoặc tròn làm phép cộng chạy trước.

**Người dùng gõ thứ không phải số.** Ở đây họ gõ `45.000`:

```java fails stdin="45.000"
void main() {
    int amount = Integer.parseInt(IO.readln());
    IO.println(amount);
}
```

```output
java.lang.NumberFormatException: For input string: "45.000"
```

Trình biên dịch không biết trước người dùng sẽ gõ gì. Vì vậy lỗi này chỉ hiện lúc đang chạy, và chương trình dừng ngay ở dòng đó. `parseInt` không nhận dấu chấm hay dấu cách. Chặng 2 dạy cách xử lý lỗi loại này.

## Tự làm

Chia đều tiền ăn cho cả nhóm và in ra phần còn dư. Lần này bạn tự đọc một con số từ đầu vào.

## Tự kiểm tra

::::deep[Tính 15% của 200.000 bằng `15 / 100 * 200_000` thì ra bao nhiêu?]
Ra 0. Máy làm từ trái sang, mà `15 / 100` là chia số nguyên nên đã ra 0. Nhân trước rồi chia sau, `200_000 * 15 / 100`, thì ra 30000.
::::

::::deep[Chuyện gì xảy ra nếu người dùng gõ số người là 0?]
Chương trình dừng với lỗi `ArithmeticException: / by zero`, vì số nguyên không chia được cho 0. Bài sau dạy cách kiểm tra trước khi chia.
::::

::::deep[`price` là `int` và bằng 1,5 tỷ. Vì sao `long total = price + price;` vẫn ra số âm?]
Vế phải được tính trước. Hai số `int` cộng nhau ra `int`, nên đã tràn trước khi cất vào `long`. `price` cũng phải là `long`.
::::

## Khi phỏng vấn hỏi

:::interview[Trong Java, 5 / 2 ra bao nhiêu? Muốn ra 2.5 thì làm sao?]{level=junior}
**Ra 2, vì hai số nguyên chia nhau cho ra số nguyên và phần thập phân bị bỏ.**

Một bên là `double` thì phần thập phân được giữ, ví dụ `5.0 / 2`. Với hai biến `int`, viết `(double) a / b`: phần `(double)` đổi `a` sang số thập phân trước khi chia. Viết `(double) (a / b)` thì đã muộn, phép chia trong ngoặc làm mất phần thập phân rồi.
:::
