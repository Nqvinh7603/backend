---
title: Record và enum
goal: Viết kiểu dữ liệu gọn bằng record, và chỉ cho chọn trong một danh sách cố định bằng enum.
minutes: 16
---

Class `Expense` chỉ chứa ba giá trị, vậy mà bạn phải viết trường, constructor, rồi hàm đọc cho từng trường. Nhóm chi lại là chuỗi, hôm gõ "Ăn uống", hôm gõ "An uong", nên tiền ăn bị chia thành hai nhóm. Java có `record` cho việc thứ nhất và `enum` cho việc thứ hai.

## Khai báo record thay cho class chỉ chứa dữ liệu

**`record` là loại class chuyên để chứa dữ liệu: bạn liệt kê các trường, Java tự tạo phần còn lại.**

```java run
enum Category {
    FOOD, TRANSPORT, BOOKS
}

record Expense(String note, Category category, int amount) {
}

void main() {
    Expense coffee = new Expense("Cà phê", Category.FOOD, 35000);
    Expense same = new Expense("Cà phê", Category.FOOD, 35000);
    IO.println(coffee.note());
    IO.println(coffee);
    IO.println(coffee.equals(same));
    IO.println(coffee == same);
}
```

```output
Cà phê
Expense[note=Cà phê, category=FOOD, amount=35000]
true
false
```

| Java tự tạo | Để làm gì |
| --- | --- |
| Trường `private final` và constructor | Nhận đủ ba giá trị |
| `note()`, `category()`, `amount()` | Đọc từng trường, tên không có chữ `get` |
| `toString()` | In object ra đọc được, thay cho `Main$Expense@5e91993f` |
| `equals()` | So từng trường với nhau |

Hai khoản cà phê có nội dung giống nhau nên `equals` ra `true`. Chúng vẫn là hai object nên `==` ra `false`.

## Tạo record mới khi cần sửa giá trị

**Trường của record không gán lại được. Muốn giá trị khác thì tạo một record mới.**

Ly cà phê 35.000 mà bạn gõ thành 53.000. Sửa lại thử:

```java fails
record Expense(String note, int amount) {
}

void main() {
    Expense coffee = new Expense("Cà phê", 53000);
    coffee.amount = 35000;
}
```

```output
error: cannot assign a value to final variable amount
```

Trường của record là `final`, tức là không gán lại được sau khi tạo. (Record nằm ở file riêng thì lỗi là `amount has private access in Expense`.)

Bấm từng dòng để thấy object `#1` giữ nguyên và object `#2` có giá đúng. Gọi `note()` thì dòng đang chạy chuyển lên dòng `record`, vì Java tạo hàm đó từ dòng ấy.

```java trace
record Expense(String note, int amount) {
}

void main() {
    Expense wrong = new Expense("Cà phê", 53000);
    Expense right = new Expense(wrong.note(), 35000);
    IO.println(wrong.amount());
    IO.println(right.amount());
}
```

```output
53000
35000
```

- Bạn truyền record cho hàm nào cũng được mà không lo bị sửa mất dữ liệu, như cái ví của Lan ở bài Tham chiếu và null.
- Ngoại lệ: trường giữ một mảng, hay object khác sửa được, thì nội dung bên trong vẫn đổi được.
- Object đổi giá trị nhiều lần theo quy tắc riêng, như chiếc ví có hàm `withdraw`, thì vẫn dùng class thường.

## Dùng enum cho danh sách giá trị cố định

**`enum` là kiểu có danh sách giá trị cố định, nên gõ sai tên thì không biên dịch được.**

Biến kiểu `Category` chỉ nhận một giá trị trong danh sách, hoặc `null`. Mỗi giá trị là một object duy nhất, nên so bằng `==` là đúng, và nó chứa thêm được dữ liệu như tên tiếng Việt:

```java run
enum Category {
    FOOD("Ăn uống"), TRANSPORT("Đi lại"), BOOKS("Sách vở");

    final String label;

    Category(String label) {
        this.label = label;
    }
}

int monthlyLimit(Category category) {
    return switch (category) {
        case FOOD -> 3000000;
        case TRANSPORT -> 800000;
        case BOOKS -> 500000;
    };
}

void main() {
    for (Category category : Category.values()) {
        IO.println(category.label + ": " + monthlyLimit(category));
    }
}
```

```output
Ăn uống: 3000000
Đi lại: 800000
Sách vở: 500000
```

| Viết | Nghĩa là |
| --- | --- |
| `FOOD("Ăn uống")` | Gọi constructor của enum với nhãn đó |
| `;` sau giá trị cuối | Cần có vì phía dưới còn code |
| `Category.values()` | Mảng mọi giá trị, theo thứ tự bạn viết |

`switch` ở trên không cần `default`, vì trình biên dịch biết `Category` chỉ có ba giá trị. Thêm nhóm quà tặng mà quên sửa `switch` thì nó báo ngay:

```java fails
enum Category {
    FOOD, TRANSPORT, BOOKS, GIFT
}

int monthlyLimit(Category category) {
    return switch (category) {
        case FOOD -> 3000000;
        case TRANSPORT -> 800000;
        case BOOKS -> 500000;
    };
}

void main() {
    IO.println(monthlyLimit(Category.GIFT));
}
```

```output
error: the switch expression does not cover all possible input values
```

Nếu viết sẵn `default -> 0`, code vẫn biên dịch được và nhóm quà tặng có hạn mức 0 đồng mà không ai biết. Khi liệt kê được hết các giá trị thì đừng thêm `default`.

## Tự làm

Tính tổng tiền của từng nhóm chi. Record `Expense` và enum `Category` đã có sẵn, bạn viết hàm cộng tiền cho một nhóm.

## Tự kiểm tra

::::deep[Vì sao nhóm chi nên là enum thay vì `String`?]
Với `String`, gõ sai chính tả thì chương trình vẫn chạy, và tiền của một nhóm bị tách thành hai. Với enum, viết sai tên là không biên dịch được.
::::

::::deep[Hai record có mọi trường bằng nhau. `equals` và `==` cho kết quả gì?]
`equals` ra `true` vì nó so nội dung. `==` ra `false` nếu đó là hai object do hai lần `new` tạo ra.
::::

::::deep[Vì sao thêm `default` vào `switch` trên enum có thể làm mất một lớp bảo vệ?]
Có `default` thì giá trị mới chạy vào nhánh đó, nên trình biên dịch không báo thiếu. Không có `default` thì mọi `switch` trả về giá trị mà thiếu nhóm mới đều không biên dịch được.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào dùng record, khi nào dùng class thường?]{level=junior}
**Dùng record khi kiểu đó chỉ mang dữ liệu và không đổi sau khi tạo, dùng class khi object có trạng thái thay đổi theo quy tắc riêng.**

Khoản chi hợp với record, chiếc ví có số dư lên xuống hợp với class. Record cho sẵn constructor, hàm đọc, `equals`, `toString` và `hashCode` (hàm đi cùng `equals`, bạn sẽ gặp ở bài Map và Set), nên ít code và ít chỗ sai hơn.
:::
