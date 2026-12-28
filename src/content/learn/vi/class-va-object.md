---
title: Class và object
goal: Gom dữ liệu đi cùng nhau, và các hàm dùng dữ liệu đó, vào một chỗ.
minutes: 15
---

Sổ chi tiêu của bạn có ba mảng: nội dung, nhóm chi và số tiền. Ô số 2 của cả ba phải nói về cùng một khoản. Tối nay bạn xếp mảng số tiền từ lớn tới nhỏ và quên hai mảng kia. Mở sổ ra, ly cà phê giá 3.500.000 đồng, còn tiền nhà thì 35.000.

Máy không báo gì, vì với nó đây là ba mảng chẳng liên quan tới nhau. Bạn cần một cách để dán nội dung và số tiền của một khoản vào cùng một chỗ.

## Mỗi khoản chi một tờ phiếu

Ở quán ăn người ta in sẵn mẫu phiếu chi, có ô "nội dung" và ô "số tiền" để trống. Mỗi lần chi thì điền một tờ. Java làm được y như vậy:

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

Đoạn `class Expense { … }` là mẫu phiếu. Nó nói một khoản chi có những gì, còn bản thân nó chưa tạo ra khoản chi nào. Mẫu như vậy gọi là class (lớp).

Tới `new Expense()` máy mới lấy ra một tờ phiếu trắng. Tờ phiếu đó gọi là object (đối tượng). Chương trình trên có hai chữ `new` nên có hai object, một cho cà phê, một cho sách.

`note` và `amount` là hai ô trên phiếu, tiếng Anh gọi là field, mình sẽ gọi là trường. Muốn đụng tới ô nào thì viết tên tờ phiếu, dấu chấm, rồi tên ô. `coffee.amount` đọc là "amount của coffee". Hàm viết trong class cũng gọi bằng dấu chấm như thế: `coffee.describe()` bảo tờ phiếu cà phê tự kể nó là gì.

Từ giờ `Expense` là một kiểu dữ liệu như `int` hay `String`, nên bạn làm được mảng `Expense[] expenses = {coffee, book};`. Đổi chỗ hai ô của mảng này thì nội dung và số tiền đi cùng nhau, ly cà phê không còn mang nhầm giá của tiền nhà.

Ở đây class nằm chung file với `main` cho gọn. Dự án thật thường để mỗi class một file trùng tên.

## Phiếu còn ô trống

Điền thiếu một ô thì sao? Chương trình vẫn chạy:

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

Lúc `new` chạy, máy dành một chỗ trong bộ nhớ đủ cho mọi trường và điền sẵn giá trị ban đầu: số là 0, `boolean` là `false`, chuỗi là `null`, tức là chưa có chuỗi nào. Vì vậy thấy chữ `null` trên màn hình thì đi tìm trường chưa ai gán. Bài sau có cách bắt người ta điền đủ ngay từ lúc tạo.

## Cộng tiền boa cho đúng chuyến xe

Bữa trưa 50.000, chuyến taxi 80.000 và bạn boa thêm 10.000 cho bác tài. Hàm `addTip` chỉ viết một lần trong class, vậy lúc chạy nó cộng vào tờ phiếu nào? Bấm từng dòng để xem. `#1`, `#2` là số mà khung này đặt cho từng object, để bạn thấy biến nào dẫn tới object nào.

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

Khi `taxi.addTip(10000)` chạy, trong khung hiện thêm một dòng tên `this`. Đó là object đứng trước dấu chấm, ở đây là `taxi`. Code của `addTip` chỉ có một bản, còn mỗi object giữ `amount` riêng, nên nhờ `this` máy mới biết cộng vào `amount` của ai. Bữa trưa vẫn là 50.000.

Cũng vì thế mà bạn không gọi trường qua tên class được:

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

`Expense` là mẫu phiếu, máy không biết bạn muốn ghi vào tờ nào. `non-static variable` ở đây nghĩa là "trường thuộc về từng object". Sửa thành `coffee.amount = 35000` là chạy. Chữ `static` có bài riêng ở phía sau.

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
