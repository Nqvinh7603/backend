---
title: static và final
goal: Biết thứ gì thuộc về class, thứ gì thuộc về từng object, và khoá lại thứ không được đổi.
minutes: 14
---

Quán của bạn cần đánh số đơn: 1, 2, 3. Bạn thêm trường `count` vào class `Order` và cộng 1 mỗi khi tạo đơn. Kết quả là đơn nào cũng mang số 1, vì object mới nào cũng có một `count` riêng bắt đầu từ 0.

## Nói dễ hiểu

**`static`** nghĩa là "thuộc về class, không thuộc về object nào". Trường `static` chỉ có **một bản**, mọi object cùng nhìn vào đó.

Hình dung một lớp học: mỗi học sinh có vở riêng, còn bảng thì cả lớp chung một cái. Trường thường là quyển vở. Trường `static` là cái bảng: ai viết lên thì cả lớp cùng thấy.

**`final`** nghĩa là "chỉ gán một lần". Gán xong thì không gán lại được nữa.

## Viết thử

```java run
class Order {
    static final int SHIP_FEE = 15000;
    static int count = 0;

    final int number;
    final int total;

    Order(int foodPrice) {
        count = count + 1;
        number = count;
        total = foodPrice + SHIP_FEE;
    }
}

void main() {
    Order first = new Order(50000);
    Order second = new Order(80000);
    IO.println("Đơn " + first.number + ": " + first.total);
    IO.println("Đơn " + second.number + ": " + second.total);
    IO.println("Số đơn đã tạo: " + Order.count);
}
```

```output
Đơn 1: 65000
Đơn 2: 95000
Số đơn đã tạo: 2
```

- `static int count`: một bản duy nhất, nên lần tạo sau đếm tiếp từ lần trước.
- `Order.count`: gọi qua **tên class**, vì nó không thuộc về đơn nào.
- `final int number`: số đơn được gán trong constructor rồi không đổi nữa.
- `static final int SHIP_FEE`: một **hằng số** (constant), tên viết hoa. Đổi phí ship thì sửa một dòng này.

Hàm cũng có thể là `static`. Bạn đã dùng một hàm như vậy: `Integer.parseInt("20")` gọi thẳng qua tên class `Integer`, không cần `new`.

## Bên trong máy

Sau khi tạo hai đơn, bộ nhớ trông như sau:

```text
class Order    SHIP_FEE = 15000    count = 2      (một bản)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

Trường `static` có từ khi class được dùng lần đầu, chưa cần object nào. Trường thường chỉ có khi `new` tạo ra object, và mỗi object một bản.

Từ đó suy ra vì sao code cũ viết `public static void main(String[] args)`. Lúc chương trình bắt đầu, chưa có object nào cả. Trước Java 25, `main` phải là `static` để máy gọi được ngay qua tên class. Từ Java 25, gặp `void main()` không `static` thì máy tự tạo một object rồi gọi `main` trên đó.

Còn `final` khoá cái gì? Nó khoá **biến**, không khoá object mà biến dẫn tới. Bấm từng dòng: `wallet` dẫn tới `#1` từ đầu tới cuối, nhưng bên trong `#1` vẫn đổi.

```java trace
class Wallet {
    int balance;
}

void main() {
    final Wallet wallet = new Wallet();
    wallet.balance = 100;
    wallet.balance = 70;
    IO.println(wallet.balance);
}
```

```output
70
```

Nhớ tờ giấy ghi địa chỉ ở bài Tham chiếu: `final` không cho ghi địa chỉ khác lên giấy, nhưng ngôi nhà vẫn sơn lại được. Muốn object không đổi thì các trường **bên trong** nó cũng phải là `final`.

## Chỗ hay sai

**Hàm `static` dùng trường của object.**

```java fails
class Order {
    int total = 50000;

    static void printTotal() {
        IO.println(total);
    }
}

void main() {
    Order.printTotal();
}
```

```output
error: non-static variable total cannot be referenced from a static context
```

`Order.printTotal()` gọi qua tên class, nên trong hàm không có `this`. Máy không biết `total` của đơn nào. Hàm cần dữ liệu của một object thì bỏ chữ `static` đi.

**Thêm `static` vào trường cho hết lỗi trên.** Chương trình biên dịch được, rồi sai theo cách khó thấy hơn:

```java run
class Order {
    static String customer;

    Order(String name) {
        customer = name;
    }
}

void main() {
    Order first = new Order("Lan");
    Order second = new Order("Minh");
    IO.println(first.customer + ", " + second.customer);
}
```

```output
Minh, Minh
```

Tên khách của đơn thứ hai đã ghi đè tên của đơn đầu, vì chỉ có một bản. Trước khi viết `static`, hãy hỏi: mỗi object có giá trị riêng, hay tất cả chung một giá trị?

## Tự làm

Cho mỗi đơn hàng một mã tăng dần, bắt đầu từ `DH1001`. Bạn cần quyết định trường nào là `static`, trường nào không.

## Tự kiểm tra

::::deep[Tạo 100 object `Order` thì có mấy `count`, mấy `number`?]
Một `count` và 100 `number`. `count` thuộc về class, còn mỗi object có một `number` riêng.
::::

::::deep[Vì sao trong hàm `static` không dùng được `this`?]
`this` là object đứng trước dấu chấm khi gọi. Hàm `static` thuộc về class, gọi được khi chưa có object nào, nên không có gì để làm `this`.
::::

::::deep[`final int[] scores = {5, 7};` rồi `scores[0] = 9;` có được không?]
Được. `final` chỉ cấm gán mảng khác cho `scores`. Các ô bên trong mảng vẫn sửa được.
::::

## Khi phỏng vấn hỏi

:::interview[Trường static khác trường thường thế nào?]{level=junior}
**Trường `static` thuộc về class và chỉ có một bản, trường thường thì mỗi object một bản.**

`static` hợp với hằng số và hàm chỉ tính từ tham số, như `Integer.parseInt`. Trên server, nhiều người dùng chung một chương trình đang chạy. Cất dữ liệu riêng của một người vào trường `static` thì người khác có thể thấy hoặc ghi đè.
:::
