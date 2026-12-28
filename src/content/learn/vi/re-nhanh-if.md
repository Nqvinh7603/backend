---
title: Rẽ nhánh với if
goal: Cho chương trình chọn làm việc này hay việc kia, tuỳ vào dữ liệu.
minutes: 15
---

Tới giờ, chương trình nào bạn viết cũng chạy hết mọi dòng, từ trên xuống dưới. Thêm vào sổ chi tiêu một dòng in ra "Hôm nay tiêu quá mức" thì ngày nào nó cũng hiện, kể cả hôm bạn chỉ mua một ly trà đá. Câu lệnh `if` cho chương trình bỏ qua dòng đó khi bạn chưa tiêu quá mức.

## Viết điều kiện với if và else

Mức chi tối đa mỗi ngày là 200.000 đồng, hôm nay người dùng gõ `250000`:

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

Trong ngoặc tròn sau `if` là điều kiện (condition), một phép tính cho kết quả đúng hoặc sai. Tính `spent > limit` cũng giống tính `2 + 3`, chỉ khác là kết quả thuộc kiểu `boolean`. Ra `true` thì máy chạy đoạn trong cặp `{ }` đầu tiên. Ra `false` thì nó nhảy qua đoạn đó và chạy đoạn của `else`, nghĩa là "nếu không thì". Nếu không cần làm gì khi điều kiện sai thì không cần viết `else`.

Dòng "Đã ghi sổ" nằm ngoài cả hai cặp ngoặc, nên ngày nào cũng hiện.

Các phép so sánh khác: nhỏ hơn là `<`, lớn hơn hoặc bằng là `>=`, nhỏ hơn hoặc bằng là `<=`, khác nhau là `!=`. So sánh bằng phải viết hai dấu, `==`, vì một dấu `=` đã dùng để gán giá trị. Viết thiếu một dấu thì trình biên dịch báo lỗi ngay:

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

`age = 18` cất số 18 vào `age`, và thứ đưa cho `if` là số 18 chứ không còn là đúng hay sai. Ở bài này bạn dùng các dấu trên cho số. So sánh hai `String` phải làm cách khác, bài về chuỗi sẽ nói.

## Tránh dấu chấm phẩy ngay sau if

Lỗi trước được trình biên dịch báo, còn lỗi này thì không:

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

50.000 chưa quá mức mà vẫn bị báo. Nguyên nhân là dấu `;` sau ngoặc tròn. Nó kết thúc câu lệnh `if` ngay tại đó, nên `if` này nghĩa là "nếu vượt mức thì không làm gì". Đoạn trong ngoặc nhọn không còn thuộc về `if` nên lúc nào cũng chạy. Tập thói quen viết `{` liền sau `)` để tránh lỗi này.

## Xét nhiều trường hợp với else if

Bãi xe thu 5.000 nếu gửi tới 2 giờ, 10.000 nếu tới 6 giờ, lâu hơn thì 20.000. Có ba trường hợp thì viết thêm `else if`. Khách này gửi 5 giờ, bấm chạy từng dòng để xem máy chạy qua những dòng nào:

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

Máy xét các điều kiện từ trên xuống và dừng ở điều kiện đúng đầu tiên. Điều kiện thứ hai chỉ cần `hours <= 6`, vì máy chỉ xét tới đó khi điều kiện đầu đã sai, tức là gửi hơn 2 giờ.

`int fee;` tạo biến `fee` mà chưa cho giá trị. Phải tạo nó ở ngoài, vì biến tạo trong một cặp `{ }` chỉ dùng được bên trong cặp đó.

Vì máy dừng ở điều kiện đúng đầu tiên, xếp sai thứ tự sẽ cho kết quả sai. Điểm 9 đáng lẽ phải là "Giỏi":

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

9 lớn hơn 5 nên máy dừng luôn ở điều kiện đầu, không xét tới `score >= 8`. Điều kiện nào khó đạt hơn thì đặt lên trước.

## Kết hợp điều kiện bằng `&&`, `||` và `!`

Quán tuyển người từ 18 tới 60 tuổi. Toán viết 18 ≤ tuổi ≤ 60, còn Java phải viết hai phép so sánh rồi nối lại: `age >= 18 && age <= 60`. Dấu `&&` đọc là "và", hai bên cùng đúng thì cả điều kiện mới đúng.

`||` đọc là "hoặc", một bên đúng là đủ: `age < 6 || age >= 60`. Dấu `!` đổi đúng thành sai và sai thành đúng, nên `!paidInCash` đúng khi `paidInCash` là `false`. Máy làm phép tính số trước, rồi so sánh, sau đó tới `&&`, cuối cùng là `||`. Dùng cả `&&` và `||` trong một điều kiện thì nên thêm ngoặc tròn để người đọc thấy rõ thứ tự.

Với `&&`, khi bên trái đã sai thì máy không tính bên phải nữa. Nhờ vậy `people != 0 && total / people > 100_000` không bao giờ chia cho 0, lỗi đã làm chương trình dừng ở bài trước.

## Tự làm

Tính giá vé xe theo tuổi của khách. Có ba mức giá, hãy để ý những tuổi nằm đúng ranh giới.

## Tự kiểm tra

::::deep[Ở ví dụ phí gửi xe, đổi `else if` thành một `if` riêng rồi gửi 1 giờ. Phí ra bao nhiêu?]
Ra 10000. `if` đầu cho 5000. `if` sau là câu lệnh riêng nên vẫn được xét, `1 <= 6` cũng đúng, và `fee` bị ghi đè.
::::

::::deep[Vì sao nên thử chương trình với đúng những số ở ranh giới, như 2 và 6?]
Vì `<` và `<=` chỉ cho kết quả khác nhau ở đúng số đó. Nếu chỉ thử với 1, 4 và 9 thì dù viết nhầm `<=` thành `<`, kết quả vẫn đúng và bạn không phát hiện ra lỗi.
::::

::::deep[Trẻ dưới 6 tuổi hoặc người từ 60 tuổi được miễn vé. Dùng `&&` thay cho `||` thì sao?]
Không ai được miễn vé. `&&` đòi cả hai bên cùng đúng, mà không ai vừa dưới 6 vừa từ 60 tuổi trở lên.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao thứ tự hai bên của && lại quan trọng?]{level=junior}
**Vì `&&` tính bên trái trước, và bên trái sai thì bên phải không được tính nữa.**

`people != 0 && total / people > 100_000` chạy an toàn. Đảo hai bên lại thì chương trình dừng với lỗi chia cho 0 khi `people` bằng 0. `||` tương tự: bên trái đúng thì bên phải bị bỏ qua.
:::
