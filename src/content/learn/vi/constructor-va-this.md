---
title: Constructor và this
goal: Tạo object có đủ dữ liệu ngay từ đầu, và hiểu this là ai.
minutes: 12
---

Trong sổ có một dòng `null: 35000 đồng`. Ai đó đã tạo một khoản chi rồi quên gán `note`, và chẳng có gì nhắc họ. Nếu tháng này có 40 khoản, mỗi khoản điền bằng tay hai ba dòng, thì sớm muộn cũng sót thêm.

Tốt hơn là thiếu dữ liệu thì khỏi tạo. Thư viện vẫn làm vậy: chưa cho biết họ tên và năm sinh thì thủ thư chưa in thẻ, nên không bao giờ có tấm thẻ để trống tên.

## Đòi đủ mới cho tạo

```java run
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        this.note = note;
        this.amount = amount;
    }
}

void main() {
    Expense coffee = new Expense("Cà phê", 35000);
    Expense book = new Expense("Sách Java", 120000);
    IO.println(coffee.note + ": " + coffee.amount);
    IO.println(book.note + ": " + book.amount);
}
```

```output
Cà phê: 35000
Sách Java: 120000
```

Đoạn `Expense(String note, int amount) { … }` là constructor (hàm tạo). Máy tự chạy nó mỗi khi có `new Expense(…)`. Trông nó giống một hàm, nhưng tên phải trùng tên class và phía trước không có kiểu trả về, kể cả `void`.

Hai giá trị trong ngoặc của `new` đi vào hai tham số theo đúng thứ tự. Rồi `this.note = note` lấy tham số `note` ở bên phải, cất vào trường `note` của object ở bên trái. `this` là "chính object này", tức tờ phiếu đang được điền.

Mỗi khoản chi giờ gọn trong một dòng. Nếu ai đó vẫn quen tay viết như bài trước:

```java fails
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        this.note = note;
        this.amount = amount;
    }
}

void main() {
    Expense coffee = new Expense();
}
```

```output
error: constructor Expense in class Main.Expense cannot be applied to given types;
required: String,int
found:    no arguments
```

Máy từ chối ngay lúc biên dịch, đúng điều mình muốn. Đọc hai dòng cuối là đủ hiểu: constructor cần một chuỗi và một số, bạn chưa đưa gì. Còn `Main.Expense` vẫn là class `Expense` của bạn, chữ `Main` lấy từ tên file `Main.java`.

Vậy sao bài trước viết `new Expense()` lại được? Vì class chưa có constructor nào thì Java tự thêm một cái rỗng, không tham số. Bạn viết cái đầu tiên của mình thì nó thôi không thêm nữa.

## Một dòng new làm ba việc

Bấm từng dòng và để ý object `#1`. Lúc mới xuất hiện nó còn trống, rồi từng trường được điền.

```java trace
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        this.note = note;
        this.amount = amount;
    }
}

void main() {
    Expense coffee = new Expense("Cà phê", 35000);
    IO.println(coffee.note + ": " + coffee.amount);
}
```

```output
Cà phê: 35000
```

Chỉ một dòng `new Expense("Cà phê", 35000)` mà máy làm lần lượt:

1. Dành chỗ cho object, các trường mang giá trị ban đầu là `null` và 0.
2. Chạy constructor, với `this` là object vừa có chỗ.
3. Đưa object đã điền xong cho biến ở bên trái dấu `=`.

## Thiếu chữ this, phiếu trắng trơn

Chữ `this.` nhìn hơi thừa. Thử bỏ nó đi:

```java run
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        note = note;
        amount = amount;
    }
}

void main() {
    Expense coffee = new Expense("Cà phê", 35000);
    IO.println(coffee.note + ": " + coffee.amount);
}
```

```output
null: 0
```

Không có lỗi nào, chỉ có một khoản chi trống. Trong constructor đang có hai thứ cùng tên `note`, là tham số và trường. Bạn viết `note` trơn thì Java hiểu là tham số, cái ở gần hơn. Thế là `note = note` gán tham số cho chính nó, còn trường thì không ai đụng tới.

Hàm `describe()` ở bài trước không cần `this.` vì trong đó chỉ có một thứ tên `note`. Trong constructor, tham số thường được đặt trùng tên với trường cho dễ đọc, nên bạn sẽ gõ `this.` ở đây rất nhiều.

## Tự làm

Viết constructor cho thẻ thư viện. Nó nhận tên, tuổi và năm làm thẻ, rồi tự tính số sách được mượn và năm hết hạn.

## Tự kiểm tra

::::deep[Vì sao nên đòi `note` và `amount` trong constructor thay vì gán sau khi tạo?]
Gán sau thì có thể quên và không ai báo. Constructor đòi đủ thì thiếu một giá trị là không biên dịch được.
::::

::::deep[Một class có 3 trường, constructor chỉ gán 2. Trường còn lại ra sao?]
Nó giữ giá trị ban đầu: 0, `false` hoặc `null` tuỳ kiểu. Máy không báo gì, nên hãy tự rà lại constructor khi thêm trường mới.
::::

::::deep[Trong một chương trình, `this` có luôn là cùng một object không?]
Không. `this` tuỳ theo lần gọi: object đang được `new` tạo ra, hoặc object đứng trước dấu chấm khi gọi hàm.
::::

## Khi phỏng vấn hỏi

:::interview[Constructor khác hàm thường ở điểm nào?]{level=junior}
**Constructor chạy một lần khi `new` tạo object, mang tên class và không có kiểu trả về.**

Việc của nó là đưa object vào trạng thái dùng được ngay. Hàm thường thì gọi bao nhiêu lần cũng được, sau khi object đã có. Nếu bạn không viết constructor nào, Java tự thêm một cái không tham số.
:::
