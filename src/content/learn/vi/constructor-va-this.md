---
title: Constructor và this
goal: Tạo object có đủ dữ liệu ngay từ đầu, và hiểu this là ai.
minutes: 12
---

Ở bài trước, quên gán `note` thì màn hình hiện `null: 35000 đồng`. Mỗi khoản chi cần vài dòng để điền, sót một dòng cũng không ai báo. Bạn muốn máy từ chối ngay khi khoản chi còn thiếu dữ liệu.

## Nói dễ hiểu

**Constructor** (hàm tạo) là đoạn code chạy ngay khi `new` tạo ra object, để điền giá trị ban đầu cho nó. Constructor đòi những gì thì ai gọi `new` phải đưa đủ những thứ đó.

Giống như làm thẻ thư viện: thủ thư hỏi họ tên và năm sinh rồi mới in thẻ. Không đưa đủ thông tin thì không có thẻ, nên không bao giờ có tấm thẻ để trống tên.

`this` nghĩa là "chính object này": object mà đoạn code đang làm việc với nó.

## Viết thử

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

- `Expense(String note, int amount)` là constructor. Nó mang đúng tên class và không ghi kiểu trả về, kể cả `void`.
- `new Expense("Cà phê", 35000)` đưa hai giá trị vào hai tham số, theo đúng thứ tự.
- `this.note = note`: bên trái là trường `note` của object, bên phải là tham số `note` vừa nhận.

## Bên trong máy

Một dòng `new Expense("Cà phê", 35000)` gồm ba việc, theo thứ tự:

1. Dành chỗ cho object, các trường mang giá trị ban đầu `null` và 0.
2. Chạy constructor, với `this` là object vừa có chỗ.
3. Đưa object đã điền xong cho biến ở bên trái dấu `=`.

Bấm từng dòng và nhìn object `#1`: lúc đầu nó trống, rồi từng trường được điền.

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

Vậy vì sao bài trước viết `new Expense()` được dù bạn chưa viết constructor nào? Class không có constructor thì Java tự thêm một cái rỗng, không tham số. Bạn viết constructor đầu tiên thì Java thôi không thêm nữa.

## Chỗ hay sai

**Vẫn gọi `new Expense()` như cũ.**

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

`Main.Expense` vẫn là class `Expense` của bạn, `Main` lấy từ tên file `Main.java`. Hai dòng cuối nói điều cần biết: constructor cần một chuỗi và một số, bạn chưa đưa gì. Đây chính là sự từ chối mà bạn muốn có ở đầu bài.

**Quên `this.`** Code vẫn biên dịch được, nhưng object trống trơn:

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

Trong constructor có hai thứ cùng tên `note`: tham số và trường. Viết `note` trơn thì Java hiểu là tham số. Dòng `note = note` gán tham số cho chính nó, còn trường không ai đụng tới. Thêm `this.` vào bên trái dấu `=` để chỉ rõ trường.

Hàm `describe()` ở bài trước không cần `this.` vì trong đó chỉ có một thứ tên `note`.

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
