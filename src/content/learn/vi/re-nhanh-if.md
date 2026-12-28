---
title: Rẽ nhánh với if
goal: Cho chương trình chọn làm việc này hay việc kia, tuỳ vào dữ liệu.
minutes: 15
---

Sổ chi tiêu cần cảnh báo khi bạn tiêu quá mức trong ngày. Tới giờ, chương trình nào bạn viết cũng chạy hết mọi dòng. Lời cảnh báo chỉ được hiện khi có chuyện, nên máy phải biết bỏ qua một đoạn code.

## Nói dễ hiểu

**Câu lệnh rẽ nhánh** (`if`) hỏi một câu chỉ có thể đúng hoặc sai. Đúng thì chạy đoạn code này, sai thì bỏ qua hoặc chạy đoạn khác.

Bạn vẫn làm vậy mỗi sáng: nếu trời mưa thì mang áo mưa. Câu "trời có mưa không" gọi là **điều kiện** (condition).

## Viết thử

Người dùng gõ `250000`.

```java run stdin="250000"
void main() {
    int spent = Integer.parseInt(IO.readln());
    int limit = 200_000;

    if (spent > limit) {
        IO.println("Vượt mức " + (spent - limit) + " đồng");
    } else {
        IO.println("Vẫn trong mức");
    }
    IO.println("Đã ghi sổ");
}
```

```output
Vượt mức 50000 đồng
Đã ghi sổ
```

- Điều kiện nằm trong ngoặc tròn sau `if`. Đúng thì chạy đoạn trong cặp `{ }` đầu tiên.
- `else` nghĩa là "nếu không thì". Đoạn của nó chỉ chạy khi điều kiện sai. Không cần thì bỏ `else`.
- Dòng cuối nằm ngoài các cặp `{ }`, nên lúc nào cũng chạy.

| Viết | Hỏi |
| --- | --- |
| `a > b`, `a < b` | Lớn hơn? Nhỏ hơn? |
| `a >= b`, `a <= b` | Lớn hơn hoặc bằng? Nhỏ hơn hoặc bằng? |
| `a == b`, `a != b` | Bằng nhau? Khác nhau? |

Bảng này dùng cho số. So hai `String` thì khác, bài về chuỗi sẽ dạy.

Ghép nhiều câu hỏi bằng ba dấu:

- `&&` là **và**: `age >= 18 && age <= 60` đúng khi cả hai bên đúng. Java không cho viết gộp `18 <= age <= 60`.
- `||` là **hoặc**: `age < 6 || age >= 60` đúng khi ít nhất một bên đúng.
- `!` là **không**: `!paidInCash` đúng khi `paidInCash` là `false`.

Máy làm phép tính số trước, rồi so sánh, rồi mới tới `&&` và `||`. Dùng cả `&&` lẫn `||` thì thêm ngoặc tròn cho rõ ý.

## Bên trong máy

Điều kiện cũng là một phép tính, kết quả thuộc kiểu `boolean`. Gặp `false`, máy **nhảy** qua đoạn trong ngoặc nhọn và làm tiếp từ sau dấu `}`.

Có hơn hai trường hợp thì nối thêm `else if`. Đây là phí gửi xe theo số giờ, người dùng gõ `5`. Bấm từng dòng để xem máy đi qua đâu.

```java trace stdin="5"
void main() {
    int hours = Integer.parseInt(IO.readln());
    int fee;
    if (hours <= 2) {
        fee = 5_000;
    } else if (hours <= 6) {
        fee = 10_000;
    } else {
        fee = 20_000;
    }
    IO.println("Phí: " + fee);
}
```

```output
Phí: 10000
```

- Máy hỏi từ trên xuống và dừng ở câu **đúng đầu tiên**. Các câu bên dưới không được hỏi nữa.
- Vì vậy câu thứ hai chỉ cần `hours <= 6`. Xuống được tới đó thì `hours` chắc chắn lớn hơn 2.
- `int fee;` chỉ đặt tên cho biến, chưa cho giá trị, nên máy không dừng ở dòng đó. Phải tạo biến ở ngoài, vì biến tạo trong một cặp `{ }` sẽ mất khi ra khỏi cặp đó.

`&&` cũng dừng sớm: bên trái sai thì máy không tính bên phải nữa. Nhờ vậy `people != 0 && total / people > 100_000` không bao giờ chia cho 0.

## Chỗ hay sai

**Viết `=` khi muốn so sánh.** Một dấu `=` là gán, hai dấu `==` mới là hỏi:

```java fails
void main() {
    int age = 17;
    if (age = 18) {
        IO.println("Vừa đủ tuổi");
    }
}
```

```output
error: incompatible types: int cannot be converted to boolean
```

`if` cần một giá trị `boolean`, mà phép gán này cho ra số 18. Sửa thành `age == 18`.

**Đặt điều kiện rộng lên trước.** Điểm 9 đáng lẽ là "Giỏi":

```java run
void main() {
    int score = 9;
    if (score >= 5) {
        IO.println("Đạt");
    } else if (score >= 8) {
        IO.println("Giỏi");
    }
}
```

```output
Đạt
```

9 cũng lớn hơn 5, nên máy dừng ngay ở câu đầu. Hãy hỏi `score >= 8` trước.

**Lỡ gõ `;` sau điều kiện.**

```java run
void main() {
    int spent = 50_000;
    if (spent > 200_000); {
        IO.println("Vượt mức");
    }
}
```

```output
Vượt mức
```

Dấu `;` kết thúc luôn câu lệnh `if`, nên đoạn trong `{ }` lúc nào cũng chạy. Máy không báo lỗi gì. Hãy viết `{` ngay sau dấu `)`.

## Tự làm

Tính giá vé xe theo tuổi của khách. Có ba mức giá, hãy để ý những tuổi nằm đúng ranh giới.

## Tự kiểm tra

::::deep[Ở ví dụ phí gửi xe, đổi `else if` thành một `if` riêng rồi gửi 1 giờ. Phí ra bao nhiêu?]
Ra 10000. `if` đầu cho 5000. `if` sau là câu hỏi riêng nên vẫn được hỏi, `1 <= 6` cũng đúng, và `fee` bị ghi đè.
::::

::::deep[Vì sao nên thử chương trình với đúng những số ở ranh giới, như 2 và 6?]
Vì `<` và `<=` chỉ cho kết quả khác nhau ở đúng số đó. Thử với 1, 4 và 9 thì viết nhầm dấu nào cũng vẫn thấy đúng.
::::

::::deep[Trẻ dưới 6 tuổi hoặc người từ 60 tuổi được miễn vé. Dùng `&&` thay cho `||` thì sao?]
Không ai được miễn vé. `&&` đòi cả hai bên cùng đúng, mà không ai vừa dưới 6 vừa từ 60 tuổi trở lên.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao thứ tự hai bên của && lại quan trọng?]{level=junior}
**Vì `&&` tính bên trái trước, và bên trái sai thì bên phải không được tính nữa.**

`people != 0 && total / people > 100_000` chạy an toàn. Đảo hai bên lại thì chương trình dừng với lỗi chia cho 0 khi `people` bằng 0. `||` tương tự: bên trái đúng thì bên phải bị bỏ qua.
:::
