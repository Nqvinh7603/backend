---
title: Class và object
goal: Gom dữ liệu đi cùng nhau, và các hàm dùng dữ liệu đó, vào một chỗ.
minutes: 15
---

Sổ chi tiêu của bạn có ba mảng: nội dung, nhóm chi và số tiền. Ô số 2 của cả ba phải nói về cùng một khoản. Tối nay bạn xếp mảng số tiền từ lớn tới nhỏ và quên hai mảng kia. Mở sổ ra, ly cà phê giá 3.500.000 đồng, còn tiền nhà thì 35.000.

Máy không báo gì, vì với nó đây là ba mảng chẳng liên quan tới nhau. Bạn cần một cách để lưu nội dung và số tiền của một khoản chi chung một chỗ.

## Khai báo class và tạo object bằng new

Hãy nghĩ tới mẫu phiếu chi in sẵn ở quán ăn: mẫu có ô "nội dung" và ô "số tiền", mỗi lần chi thì điền một tờ. Trong Java, bạn viết một mẫu như vậy rồi tạo từng khoản chi từ mẫu đó:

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

Đoạn `class Expense { … }` là một class (lớp), tương ứng với mẫu phiếu. Class mô tả một khoản chi gồm những dữ liệu gì, còn bản thân nó chưa tạo ra khoản chi nào.

Khi chạy `new Expense()`, máy mới tạo ra một khoản chi cụ thể theo mẫu đó. Khoản chi này gọi là object (đối tượng), tương ứng với một tờ phiếu. Chương trình trên có hai chữ `new` nên có hai object, một cho cà phê, một cho sách.

`note` và `amount` là hai trường (field), tức là các biến nằm trong mỗi object. Muốn đọc hoặc gán một trường thì viết tên biến giữ object, dấu chấm, rồi tên trường. `coffee.amount` đọc là "amount của coffee". Hàm viết trong class cũng gọi bằng dấu chấm như thế: `coffee.describe()` trả về dòng mô tả của khoản cà phê.

Từ giờ `Expense` là một kiểu dữ liệu như `int` hay `String`, nên bạn làm được mảng `Expense[] expenses = {coffee, book};`. Khi bạn sắp xếp mảng này, nội dung và số tiền của một khoản luôn đi cùng nhau, nên ly cà phê không còn bị ghi nhầm giá của tiền nhà.

Ở đây class nằm chung file với `main` cho gọn. Dự án thật thường để mỗi class một file trùng tên.

## Trường chưa gán có giá trị mặc định 0, false hoặc null

Đoạn dưới đây tạo một khoản chi nhưng quên gán `note`. Chương trình vẫn chạy:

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

Lúc `new` chạy, máy dành một chỗ trong bộ nhớ đủ cho mọi trường và điền sẵn giá trị ban đầu: số là 0, `boolean` là `false`, chuỗi là `null`, tức là chưa có chuỗi nào. Vì vậy khi thấy chữ `null` trên màn hình, hãy tìm xem trường nào chưa được gán. Bài sau dạy cách bắt buộc truyền đủ giá trị ngay lúc tạo object.

## Từ khoá this chỉ object đang được gọi hàm

Bữa trưa 50.000, chuyến taxi 80.000 và bạn boa thêm 10.000 cho bác tài. Hàm `addTip` chỉ viết một lần trong class, nên lúc chạy máy phải biết cộng vào khoản chi nào. Bấm từng dòng để xem. `#1`, `#2` là số mà khung này đặt cho từng object, để bạn thấy biến nào đang giữ object nào.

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

Khi `taxi.addTip(10000)` chạy, trong khung hiện thêm một dòng tên `this`. Đó là object đứng trước dấu chấm, ở đây là `taxi`. Code của `addTip` chỉ có một bản, còn mỗi object giữ `amount` riêng, nên nhờ `this` máy mới biết cộng vào `amount` của object nào. Bữa trưa vẫn là 50.000.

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

`Expense` là tên class, nên máy không biết bạn muốn gán cho object nào. `non-static variable` ở đây nghĩa là "trường thuộc về từng object". Sửa thành `coffee.amount = 35000` thì chương trình chạy được. Chữ `static` có bài riêng ở phía sau.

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
