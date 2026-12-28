---
title: Rẽ nhánh với if
goal: Cho chương trình chọn làm việc này hay việc kia, tuỳ vào dữ liệu.
minutes: 15
---

Tới giờ, chương trình nào bạn viết cũng chạy hết mọi dòng, từ trên xuống dưới. Thêm vào sổ chi tiêu một dòng "Hôm nay tiêu quá mức" thì ngày nào nó cũng hiện, kể cả hôm cả ngày chỉ uống một ly trà đá. Dòng đó phải có lúc bị bỏ qua.

## Chỉ nhắc khi tiêu quá 200.000

Mức mỗi ngày là 200.000 đồng, hôm nay người dùng gõ `250000`:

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

Trong ngoặc tròn sau `if` là một câu hỏi có hai đáp án, đúng hoặc sai. Nó gọi là điều kiện (condition). Tính `spent > limit` cũng giống tính `2 + 3`, chỉ khác là kết quả thuộc kiểu `boolean`. Ra `true` thì máy chạy đoạn trong cặp `{ }` đầu tiên. Ra `false` thì nó nhảy qua đoạn đó và chạy đoạn của `else`, nghĩa là "nếu không thì". Không có gì để làm khi sai thì bỏ luôn `else`.

Dòng "Đã ghi sổ" nằm ngoài cả hai cặp ngoặc, nên ngày nào cũng hiện.

Muốn hỏi nhỏ hơn thì viết `<`, lớn hơn hoặc bằng là `>=`, nhỏ hơn hoặc bằng là `<=`, khác nhau là `!=`. Hỏi bằng nhau phải viết hai dấu, `==`, vì một dấu đã dành cho việc gán. Viết thiếu một dấu là máy nhắc ngay:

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

`age = 18` cất số 18 vào `age`, và thứ đưa cho `if` là số 18 chứ không còn là đúng hay sai. Những dấu này dùng cho số. So hai `String` phải làm cách khác, đợi tới bài về chuỗi.

## Tiêu 50.000 mà vẫn bị nhắc

Lỗi trước máy báo, lỗi này thì không:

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

50.000 đâu có quá mức. Thủ phạm là dấu `;` sau ngoặc tròn. Nó kết thúc câu lệnh `if` ngay tại đó, thành ra "nếu lố thì không làm gì". Đoạn trong ngoặc nhọn đứng riêng một mình và lúc nào cũng chạy. Tập thói quen viết `{` liền sau `)` thì khó lọt dấu này vào.

## Phí gửi xe có ba mức

Bãi xe thu 5.000 nếu gửi tới 2 giờ, 10.000 nếu tới 6 giờ, lâu hơn thì 20.000. Ba trường hợp thì nối thêm `else if`. Khách này gửi 5 giờ, bấm từng dòng xem máy ghé những đâu:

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

Máy hỏi từ trên xuống và dừng ở câu đúng đầu tiên. Câu thứ hai chỉ cần `hours <= 6`, vì đã xuống được tới đó thì chắc chắn hơn 2 giờ rồi.

`int fee;` mới đặt tên, chưa cho giá trị. Phải tạo nó ở ngoài, vì biến tạo trong một cặp `{ }` thì ra khỏi cặp đó là mất.

Dừng ở câu đúng đầu tiên cũng có mặt trái. Điểm 9 đáng lẽ phải là "Giỏi":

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

9 lớn hơn 5 nên máy dừng luôn ở câu đầu, không bao giờ hỏi tới 8. Câu nào hẹp hơn thì đặt lên trước.

## Hỏi hai điều trong một câu

Quán tuyển người từ 18 tới 60 tuổi. Toán viết 18 ≤ tuổi ≤ 60, còn Java bắt hỏi hai lần rồi nối lại: `age >= 18 && age <= 60`. Dấu `&&` đọc là "và", hai bên cùng đúng thì cả câu mới đúng.

`||` đọc là "hoặc", một bên đúng là đủ: `age < 6 || age >= 60`. Dấu `!` lật ngược câu trả lời, `!paidInCash` đúng khi `paidInCash` là `false`. Máy làm phép tính số trước, rồi so sánh, sau cùng mới tới `&&` và `||`. Dùng cả hai dấu đó trong một câu thì thêm ngoặc tròn cho người đọc sau này khỏi đoán.

`&&` có một nết hay: bên trái đã sai thì nó khỏi tính bên phải. Nhờ vậy `people != 0 && total / people > 100_000` không bao giờ chia cho 0, cái lỗi làm chương trình dừng ở bài trước.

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
