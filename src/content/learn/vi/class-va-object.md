---
title: Class và object
goal: Gom dữ liệu đi cùng nhau, và các hàm dùng dữ liệu đó, vào một chỗ.
minutes: 15
---

Sổ chi tiêu của bạn đang dùng ba mảng: nội dung, nhóm chi, số tiền. Ô số 2 của cả ba mảng phải nói về cùng một khoản. Bạn xếp lại mảng số tiền mà quên hai mảng kia, thế là ly cà phê mang giá của tiền nhà. Máy không báo gì, vì nó chỉ thấy ba mảng rời nhau.

## Nói dễ hiểu

**Class** (lớp) là bản mô tả một loại đồ vật: nó có những dữ liệu gì và làm được những việc gì. **Object** (đối tượng) là một món cụ thể, tạo ra theo bản mô tả đó.

Class giống mẫu phiếu chi in sẵn, có ô "nội dung" và ô "số tiền" còn trống. Mỗi tờ phiếu bạn điền là một object. Tờ nào cũng có đủ hai ô đó, nhưng chữ điền trong ô thì mỗi tờ một khác.

## Viết thử

```java run
class Expense {
    String note;
    int amount;

    String describe() {
        return note + ": " + amount + " đồng";
    }
}

void main() {
    Expense coffee = new Expense();
    coffee.note = "Cà phê";
    coffee.amount = 35000;

    Expense book = new Expense();
    book.note = "Sách Java";
    book.amount = 120000;

    IO.println(coffee.describe());
    IO.println(book.describe());
}
```

```output
Cà phê: 35000 đồng
Sách Java: 120000 đồng
```

| Viết | Nghĩa |
| --- | --- |
| `class Expense { … }` | Mô tả loại đồ vật tên là `Expense`. Riêng đoạn này chưa tạo ra khoản chi nào. |
| `String note;` | Một **trường** (field): biến nằm trong object. Mỗi object có bản riêng. |
| `new Expense()` | Tạo một object mới. |
| `coffee.amount` | Dấu chấm đọc là "của": `amount` của `coffee`. |
| `coffee.describe()` | Gọi hàm `describe` cho object `coffee`. |

`Expense` giờ là một kiểu dữ liệu như `int` hay `String`, nên bạn tạo được mảng `Expense[] expenses = {coffee, book};`. Đổi chỗ hai ô của mảng thì nội dung và số tiền đi cùng nhau. Lỗi ở đầu bài không còn chỗ để xảy ra.

Ở đây class nằm chung file với `main` cho gọn. Dự án thật thường để mỗi class một file trùng tên.

## Bên trong máy

Gặp `new Expense()`, máy dành một chỗ trong bộ nhớ đủ chứa mọi trường của `Expense`. Các trường chưa gán nhận giá trị ban đầu: số là 0, `boolean` là `false`, chuỗi là `null`, nghĩa là chưa có chuỗi nào.

Bấm từng dòng để xem hai object được tạo ra và thay đổi. `#1`, `#2` là số mà khung này đặt cho từng object, để bạn thấy biến nào dẫn tới object nào.

```java trace
class Expense {
    String note;
    int amount;

    void addTip(int tip) {
        amount = amount + tip;
    }
}

void main() {
    Expense lunch = new Expense();
    Expense taxi = new Expense();
    lunch.amount = 50000;
    taxi.amount = 80000;
    taxi.addTip(10000);
    IO.println(lunch.amount);
    IO.println(taxi.amount);
}
```

```output
50000
90000
```

Lúc `taxi.addTip(10000)` chạy, khung hiện thêm một dòng tên là `this`. Đó là object đứng trước dấu chấm, ở đây là `taxi`.

Mỗi object có `amount` riêng, còn code của `addTip` chỉ có một bản cho cả class. Nhờ `this`, máy biết phải cộng vào `amount` của ai. Vì vậy `lunch` không đổi.

## Chỗ hay sai

**Gọi trường qua tên class.** Bạn viết `Expense.amount` thay vì `coffee.amount`:

```java fails
class Expense {
    String note;
    int amount;
}

void main() {
    Expense coffee = new Expense();
    Expense.amount = 35000;
}
```

```output
error: non-static variable amount cannot be referenced from a static context
```

`Expense` chỉ là mẫu phiếu, nên máy không biết bạn muốn ghi vào tờ nào. `non-static variable` ở đây nghĩa là "trường thuộc về từng object". Sửa thành `coffee.amount = 35000`. Chữ `static` có bài riêng ở phía sau.

**Quên điền một trường.** Chương trình vẫn chạy:

```java run
class Expense {
    String note;
    int amount;
}

void main() {
    Expense coffee = new Expense();
    coffee.amount = 35000;
    IO.println(coffee.note + ": " + coffee.amount + " đồng");
}
```

```output
null: 35000 đồng
```

Thấy `null` trên màn hình thì tìm trường chưa được gán. Bài sau có cách để máy bắt bạn điền đủ ngay lúc tạo.

## Tự làm

Class `Expense` đã có ba trường: nội dung, đơn giá, số lượng. Viết hàm `describe()` để mỗi khoản chi tự nói ra nó là gì và hết bao nhiêu tiền.

## Tự kiểm tra

::::deep[Chương trình có `class Expense { … }` nhưng không có chữ `new` nào. Có bao nhiêu khoản chi?]
Không có khoản nào. Class chỉ là bản mô tả, mỗi lần chạy `new` mới có thêm một object.
::::

::::deep[Vì sao `coffee.describe()` và `book.describe()` chạy cùng một đoạn code mà ra hai kết quả?]
Mỗi lần gọi, `this` là một object khác. Hàm đọc `note` và `amount` của đúng object đó.
::::

::::deep[Vì sao đặt `describe()` trong class lại đỡ nhầm hơn một hàm rời nhận `note` và `amount`?]
Với hàm rời, nơi gọi có thể truyền nội dung của khoản này với số tiền của khoản kia. Hàm trong class lấy cả hai từ một object.
::::

## Khi phỏng vấn hỏi

:::interview[Class và object khác nhau thế nào?]{level=junior}
**Class là bản mô tả một loại đồ vật, object là một món cụ thể tạo từ class bằng `new`.**

Class nói có những trường và hàm nào. Mỗi object giữ giá trị riêng cho các trường, còn code của hàm thì dùng chung. Sổ của bạn có một class `Expense`, còn object `Expense` thì có thể có hàng trăm.
:::
