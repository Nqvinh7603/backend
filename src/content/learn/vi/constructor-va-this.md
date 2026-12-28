---
title: Constructor và this
goal: Tạo object có đủ dữ liệu ngay từ đầu, và hiểu this chỉ object nào.
minutes: 12
---

Trong sổ có một dòng `null: 35000 đồng`. Ai đó đã tạo một khoản chi rồi quên gán `note`, và Java không báo lỗi gì. Nếu tháng này có 40 khoản, mỗi khoản phải viết hai ba dòng gán, thì sớm muộn cũng quên thêm.

Tốt hơn là không cho tạo object khi còn thiếu dữ liệu. Thư viện cũng làm vậy khi cấp thẻ: bạn phải khai họ tên và năm sinh thì thủ thư mới in thẻ, nên không có tấm thẻ nào để trống tên. Trong Java, constructor làm việc này.

## Viết constructor để bắt buộc truyền đủ dữ liệu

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

Hai giá trị trong ngoặc của `new` đi vào hai tham số theo đúng thứ tự. Rồi `this.note = note` lấy tham số `note` ở bên phải, cất vào trường `note` của object ở bên trái. `this` là "chính object này", tức object đang được tạo.

Mỗi khoản chi giờ chỉ cần một dòng. Nếu ai đó vẫn viết `new Expense()` như bài trước:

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

Trình biên dịch báo lỗi trước khi chương trình chạy, đúng điều ta muốn. Hai dòng cuối cho biết lý do: `required` là constructor cần một chuỗi và một số, `found` là bạn chưa truyền gì. Còn `Main.Expense` vẫn là class `Expense` của bạn, chữ `Main` lấy từ tên file `Main.java`.

Bài trước viết `new Expense()` được vì khi class chưa có constructor nào, Java tự thêm một constructor rỗng, không tham số. Khi bạn đã tự viết constructor thì Java không thêm nữa.

## Lệnh new cấp bộ nhớ, chạy constructor rồi trả về object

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

1. Dành một chỗ trong bộ nhớ cho object, các trường mang giá trị ban đầu là `null` và 0.
2. Chạy constructor, với `this` là object ở bước 1.
3. Gán object đã có đủ dữ liệu cho biến ở bên trái dấu `=`.

## Quên this trong constructor làm trường không được gán

Đoạn dưới đây bỏ `this.` trong constructor để xem chuyện gì xảy ra:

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

Chương trình không báo lỗi, nhưng khoản chi không có dữ liệu. Trong constructor đang có hai thứ cùng tên `note`, là tham số và trường. Khi bạn viết `note` mà không có `this.`, Java hiểu đó là tham số, vì tham số che mất trường trùng tên. Vì vậy `note = note` gán tham số cho chính nó, còn trường vẫn giữ giá trị ban đầu.

Hàm `describe()` ở bài trước không cần `this.` vì trong đó chỉ có một thứ tên `note`. Trong constructor, tham số thường được đặt trùng tên với trường cho dễ đọc, nên bạn sẽ gõ `this.` ở đây rất nhiều.

## Tự làm

Viết constructor cho thẻ thư viện. Nó nhận tên, tuổi và năm làm thẻ, rồi tự tính số sách được mượn và năm hết hạn.

## Tự kiểm tra

::::deep[Vì sao nên đòi `note` và `amount` trong constructor thay vì gán sau khi tạo?]
Nếu gán sau, bạn có thể quên mà Java không báo. Khi constructor yêu cầu đủ, thiếu một giá trị là code không biên dịch được.
::::

::::deep[Một class có 3 trường, constructor chỉ gán 2. Trường còn lại ra sao?]
Nó giữ giá trị ban đầu: 0, `false` hoặc `null` tuỳ kiểu. Máy không báo gì, nên hãy tự kiểm tra lại constructor khi thêm trường mới.
::::

::::deep[Trong một chương trình, `this` có luôn là cùng một object không?]
Không. `this` tuỳ theo lần gọi: object đang được `new` tạo ra, hoặc object đứng trước dấu chấm khi gọi hàm.
::::

## Khi phỏng vấn hỏi

:::interview[Constructor khác hàm thường ở điểm nào?]{level=junior}
**Constructor chạy một lần khi `new` tạo object, mang tên class và không có kiểu trả về.**

Nhiệm vụ của nó là gán đủ dữ liệu để object dùng được ngay. Hàm thường thì gọi bao nhiêu lần cũng được, sau khi object đã có. Nếu bạn không viết constructor nào, Java tự thêm một cái không tham số.
:::
