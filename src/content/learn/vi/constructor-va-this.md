---
title: Constructor và this
goal: Tạo object có đủ dữ liệu ngay từ đầu, và hiểu this chỉ object nào.
minutes: 12
---

Trong sổ có một dòng `null: 35000 đồng`, vì ai đó tạo khoản chi rồi quên gán `note`. Java không báo lỗi gì, nên tháng có 40 khoản thì sớm muộn cũng quên thêm.

## Viết constructor để bắt buộc truyền đủ dữ liệu

**Constructor đòi đủ dữ liệu ngay khi tạo object. Thiếu một giá trị thì code không biên dịch được.**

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

| Phần trong code | Nghĩa |
| --- | --- |
| `Expense(String note, int amount) { … }` | Constructor (hàm tạo), máy tự chạy mỗi khi có `new Expense(…)`. Tên phải trùng tên class, phía trước không có kiểu trả về, kể cả `void` |
| `this` | "Chính object này", tức object đang được tạo |
| `this.note = note` | Cất tham số `note` vào trường `note` của object |

Hai giá trị sau `new` đi vào hai tham số theo đúng thứ tự. Nếu ai đó vẫn viết `new Expense()` như bài trước:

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

`required` là thứ constructor cần, `found` là thứ bạn đã truyền. `Main.Expense` vẫn là class `Expense`, chữ `Main` lấy từ tên file `Main.java`.

Bài trước viết `new Expense()` được vì class chưa có constructor nào thì Java tự thêm một constructor rỗng. Bạn đã tự viết constructor thì Java không thêm nữa.

## Lệnh new cấp bộ nhớ, chạy constructor rồi trả về object

**`new` tạo object trống trước, rồi constructor mới điền từng trường.**

Bấm từng dòng và để ý object `#1`.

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

Với một dòng `new Expense("Cà phê", 35000)`, máy làm lần lượt:

1. Dành chỗ trong bộ nhớ cho object, các trường ban đầu là `null` và 0.
2. Chạy constructor, với `this` là object ở bước 1.
3. Gán object đã đủ dữ liệu cho biến bên trái dấu `=`.

## Quên this trong constructor làm trường không được gán

**Quên `this.` thì tham số được gán cho chính nó, còn trường giữ giá trị ban đầu. Máy không báo lỗi.**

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

Trong constructor có hai thứ cùng tên `note`. Viết `note` thì Java hiểu là tham số, vì tham số che mất trường trùng tên. Viết `this.note` mới là trường.

Hàm `describe()` ở bài trước không cần `this.` vì trong đó chỉ có một thứ tên `note`.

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
