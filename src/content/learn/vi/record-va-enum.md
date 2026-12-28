---
title: Record và enum
goal: Viết kiểu dữ liệu gọn bằng record, và chỉ cho chọn trong một danh sách cố định bằng enum.
minutes: 16
---

Class `Expense` của bạn chỉ để mang ba giá trị, mà phải viết trường, constructor, rồi hàm đọc từng trường. In thẳng object thì ra một dòng lạ như `Main$Expense@5e91993f`. Còn nhóm chi là một chuỗi, nên chỗ ghi "Ăn uống", chỗ ghi "An uong", và tổng tháng tách thành hai nhóm.

## Nói dễ hiểu

**Record** là loại class sinh ra để mang dữ liệu. Bạn chỉ liệt kê các trường, Java viết phần còn lại. Nó giống tờ hoá đơn đã in: đọc thoải mái, không tẩy sửa được, sai thì in tờ khác.

**Enum** là một kiểu có danh sách giá trị cố định do bạn đặt tên. Nó giống ô chọn trên biểu mẫu: chỉ chọn được mục có sẵn, không gõ tự do.

## Viết thử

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

Từ một dòng `record Expense(…)`, Java viết sẵn cho bạn:

- Ba trường `private final` và constructor nhận đủ ba giá trị.
- Ba hàm đọc `note()`, `category()`, `amount()`. Tên hàm trùng tên trường, không có chữ `get`.
- `toString()`, hàm được gọi khi in object, cho ra dòng chữ đọc được.
- `equals()` so từng trường. Hai object khác nhau mà nội dung giống nhau thì `equals` ra `true`, còn `==` vẫn ra `false`.

Kiểu `Category` chỉ nhận ba giá trị trên (hoặc `null`). Gõ sai thành `Category.FOD` là không biên dịch được.

## Bên trong máy

Trường của record là `final`, nên tạo xong thì không gán lại được. Cần số tiền khác thì tạo record mới. Bấm từng dòng: `#1` giữ nguyên, `#2` là bản đúng. Gọi `note()` thì khung nhảy lên dòng `record`, vì hàm đó do Java viết sẵn từ dòng ấy.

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

Đổi lại, bạn đưa record này cho hàm nào cũng yên tâm, vì không ai sửa được nó: số không gán lại được, còn `String` thì không bao giờ đổi. Trường là mảng thì khác, các ô bên trong vẫn sửa được. Lỗi "ví của Lan bị trừ" ở bài Tham chiếu không xảy ra được ở đây.

Còn enum thì mỗi giá trị là **một object duy nhất**, được tạo một lần khi enum được dùng lần đầu. Mọi chỗ viết `Category.FOOD` đều dẫn tới object đó, nên so enum bằng `==` là đúng.

Vì là object, giá trị enum mang được dữ liệu, và dùng được với `switch`:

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

- `FOOD("Ăn uống")` gọi constructor của enum với nhãn đó. Danh sách giá trị kết thúc bằng dấu chấm phẩy khi phía sau còn code.
- `Category.values()` trả về mảng mọi giá trị, theo thứ tự bạn viết. Vòng `for (Category category : …)` lần lượt lấy từng ô của mảng.
- `switch` ở đây không cần `default`, vì trình biên dịch biết đủ danh sách.

## Chỗ hay sai

**Thêm giá trị mới mà quên một chỗ.** Bạn thêm nhóm `GIFT` nhưng quên hàm tính hạn mức:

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

Lỗi này có ích: máy chỉ đúng chỗ cần viết thêm. Nếu có sẵn `default -> 0`, code vẫn biên dịch và quà tặng lặng lẽ có hạn mức 0 đồng. Với enum, đừng thêm `default` khi bạn liệt kê được hết.

**Gán lại trường của record.**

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

Khi record nằm ở file riêng, máy báo `amount has private access in Expense`. Cách sửa vẫn vậy: tạo record mới. Thứ thay đổi nhiều lần theo luật riêng, như chiếc ví có `withdraw`, thì viết bằng class thường.

## Tự làm

Tính tổng tiền của từng nhóm chi. Record `Expense` và enum `Category` đã có sẵn, bạn viết hàm cộng tiền cho một nhóm.

## Tự kiểm tra

::::deep[Vì sao nhóm chi nên là enum thay vì `String`?]
Chuỗi thì gõ sai chính tả vẫn chạy, rồi tổng bị tách nhóm. Với enum, viết sai tên là không biên dịch được.
::::

::::deep[Hai record có mọi trường bằng nhau. `equals` và `==` cho kết quả gì?]
`equals` ra `true` vì nó so nội dung. `==` ra `false` nếu đó là hai object do hai lần `new` tạo ra.
::::

::::deep[Vì sao thêm `default` vào `switch` trên enum có thể làm mất một lớp bảo vệ?]
Có `default` thì giá trị mới luôn có chỗ rơi vào, nên máy không nhắc nữa. Không có `default` thì mọi `switch` cho ra giá trị mà thiếu nhóm mới đều không biên dịch được.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào dùng record, khi nào dùng class thường?]{level=junior}
**Dùng record khi kiểu đó chỉ mang dữ liệu và không đổi sau khi tạo, dùng class khi object có trạng thái thay đổi theo luật.**

Khoản chi hợp với record, chiếc ví có số dư lên xuống hợp với class. Record cho sẵn constructor, hàm đọc, `equals`, `toString` và `hashCode` (hàm đi cùng `equals`, bạn sẽ gặp ở bài Map và Set), nên ít code và ít chỗ sai hơn.
:::
