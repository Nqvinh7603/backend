---
title: Record và enum
goal: Viết kiểu dữ liệu gọn bằng record, và chỉ cho chọn trong một danh sách cố định bằng enum.
minutes: 16
---

Class `Expense` chỉ có việc mang ba giá trị, vậy mà bạn phải viết trường, viết constructor, rồi viết hàm đọc cho từng trường. Xong xuôi in thử một khoản ra xem, màn hình hiện `Main$Expense@5e91993f`.

Cuối tháng lại thêm một chuyện. Nhóm chi đang là chuỗi, có hôm bạn gõ "Ăn uống", có hôm gõ "An uong", và tiền ăn bị chia thành hai nhóm.

Java có hai kiểu viết riêng cho hai chuyện này.

## Một dòng thay cho cả class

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

`record Expense(String note, Category category, int amount)` là một class chuyên để mang dữ liệu. Bạn chỉ kể tên các trường, phần còn lại Java viết hộ:

- ba trường `private final` và constructor nhận đủ ba giá trị;
- ba hàm đọc `note()`, `category()`, `amount()`, tên trùng với tên trường và không có chữ `get`;
- `toString()`, hàm được gọi khi bạn in object, nên giờ in ra đọc được;
- `equals()`, so từng trường với nhau.

Hai dòng cuối của kết quả cho thấy khác biệt giữa `equals` và `==`. Hai khoản cà phê có nội dung giống nhau nên `equals` ra `true`. Chúng vẫn là hai object nên `==` ra `false`.

## Ghi nhầm giá thì viết phiếu mới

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

Trường của record là `final`, tạo xong là chốt. (Nếu record nằm ở file riêng, máy sẽ báo `amount has private access in Expense`.) Nó giống tờ hoá đơn đã in, sai thì in tờ khác. Bấm từng dòng để thấy `#1` giữ nguyên và `#2` là tờ đúng. Khi gọi `note()`, khung nhảy lên dòng `record`, vì Java viết hàm đó từ chính dòng ấy.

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

Hơi tốn công, bù lại bạn đưa khoản chi này cho hàm nào cũng được mà không lo nó bị sửa sau lưng, như cái ví của Lan ở bài Tham chiếu. Chỉ trường kiểu mảng là còn hở, vì các ô của mảng vẫn gán lại được.

Thứ gì đổi nhiều lần theo luật riêng, như chiếc ví có `withdraw`, thì vẫn viết bằng class thường.

## Nhóm chi chọn từ danh sách

`enum` là một kiểu có danh sách giá trị cố định do bạn đặt tên, giống ô chọn trên biểu mẫu. Biến kiểu `Category` chỉ nhận được một trong ba giá trị kia, hoặc `null`. Gõ nhầm `Category.FOD` thì không biên dịch được, nên không còn chuyện "An uong".

Mỗi giá trị của enum là một object duy nhất, tạo một lần khi enum được dùng lần đầu. Vì vậy so enum bằng `==` là đúng. Và đã là object thì nó mang theo được dữ liệu, chẳng hạn cái tên tiếng Việt để in ra:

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

`FOOD("Ăn uống")` gọi constructor của enum với nhãn đó. Sau giá trị cuối có dấu `;` vì phía dưới còn code. `Category.values()` trả về một mảng gồm mọi giá trị, theo thứ tự bạn viết.

`switch` trong `monthlyLimit` không có `default` mà vẫn chạy, vì trình biên dịch biết danh sách chỉ có ba. Điều này có lợi vào ngày bạn thêm nhóm quà tặng:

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

Máy chỉ ngay hàm còn thiếu một dòng. Nếu trước đó bạn viết sẵn `default -> 0` cho chắc ăn, code vẫn biên dịch và quà tặng âm thầm có hạn mức 0 đồng. Liệt kê hết được thì đừng thêm `default`.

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
