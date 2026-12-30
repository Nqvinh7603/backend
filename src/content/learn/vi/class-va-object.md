---
title: Class và object
goal: Gom dữ liệu đi cùng nhau, và các hàm dùng dữ liệu đó, vào một chỗ.
minutes: 15
---

Sổ chi tiêu của bạn có ba mảng: nội dung, nhóm chi và số tiền. Tối nay bạn xếp mảng số tiền từ lớn tới nhỏ và quên hai mảng kia, nên ly cà phê thành 3.500.000 đồng, còn tiền nhà thành 35.000. Bạn cần một cách để lưu nội dung và số tiền của một khoản chi chung một chỗ.

## Khai báo class và tạo object bằng new

**Class mô tả một khoản chi gồm những gì. Mỗi lần chạy `new` mới tạo ra một khoản chi cụ thể.**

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

| Tên gọi | Trong code | Nghĩa |
| --- | --- | --- |
| Class (lớp) | `class Expense { … }` | Bản mô tả, tự nó chưa tạo ra khoản chi nào |
| Object (đối tượng) | `new Expense()` | Một khoản chi cụ thể. Có hai chữ `new` nên có hai object |
| Trường (field) | `coffee.amount` | Biến nằm trong object, đọc là "amount của coffee" |
| Hàm trong class | `coffee.describe()` | Gọi bằng dấu chấm, trả về dòng mô tả của khoản cà phê |

`Expense` giờ là một kiểu dữ liệu như `int` hay `String`, nên bạn làm được mảng `Expense[] expenses = {coffee, book};`. Khi sắp xếp mảng này, nội dung và số tiền của một khoản luôn đi cùng nhau.

Ở đây class nằm chung file với `main` cho gọn. Dự án thật thường để mỗi class một file trùng tên.

## Trường chưa gán có giá trị mặc định 0, false hoặc null

**Quên gán một trường thì chương trình vẫn chạy, và trường đó mang giá trị mặc định.**

Đoạn này quên gán `note`:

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

| Kiểu của trường | Giá trị lúc `new` vừa chạy xong |
| --- | --- |
| Số | 0 |
| `boolean` | `false` |
| Chuỗi | `null`, tức là chưa có chuỗi nào |

Khi thấy chữ `null` trên màn hình, hãy tìm xem trường nào chưa được gán. Bài sau dạy cách bắt buộc truyền đủ giá trị ngay lúc tạo object.

## Từ khoá this chỉ object đang được gọi hàm

**`this` là object đứng trước dấu chấm lúc gọi hàm. Nhờ nó, máy biết phải sửa trường của object nào.**

Bữa trưa 50.000, chuyến taxi 80.000, bạn boa thêm 10.000 cho bác tài. Bấm từng dòng để xem. `#1`, `#2` là số mà khung này đặt cho từng object.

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

Code của `addTip` chỉ có một bản, còn mỗi object giữ `amount` riêng. Khi `taxi.addTip(10000)` chạy, `this` là `taxi`, nên chỉ `amount` của `taxi` tăng, bữa trưa vẫn là 50.000.

Vì mỗi object có trường riêng nên bạn không gán trường qua tên class được:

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

`Expense` là tên class, máy không biết bạn muốn gán cho object nào. `non-static variable` ở đây nghĩa là "trường thuộc về từng object". Sửa thành `coffee.amount = 35000` thì chạy được. Chữ `static` có bài riêng ở phía sau.

## Tự làm

Class `Expense` đã có ba trường: nội dung, đơn giá, số lượng. Viết hàm `describe()` trả về nội dung và tổng số tiền của khoản chi đó.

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
**Class là bản mô tả một loại dữ liệu, object là một thực thể cụ thể tạo từ class bằng `new`.**

Class nói có những trường và hàm nào. Mỗi object giữ giá trị riêng cho các trường, còn code của hàm thì dùng chung. Sổ của bạn có một class `Expense`, còn object `Expense` thì có thể có hàng trăm.
:::
