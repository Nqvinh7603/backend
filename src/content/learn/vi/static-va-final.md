---
title: static và final
goal: Biết thứ gì thuộc về class, thứ gì thuộc về từng object, và khoá lại thứ không được đổi.
minutes: 14
---

Quán của bạn muốn đơn hàng tự có số: đơn 1, đơn 2, đơn 3. Bạn thêm trường `count` vào class `Order`, mỗi lần tạo đơn thì cộng 1. Chạy thử, đơn nào cũng mang số 1, vì mỗi object mới có một `count` riêng, bắt đầu lại từ 0.

## Trường static dùng chung cho mọi object của class

**Trường `static` chỉ có một bản, mọi object của class dùng chung.**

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

Tạo xong hai đơn, bộ nhớ trông như sau:

```text
class Order    SHIP_FEE = 15000    count = 2      (một bản)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

| Khai báo | Nghĩa |
| --- | --- |
| `static int count` | Thuộc về class, nên gọi qua tên class: `Order.count` |
| `final int number` | Mỗi đơn một bản, chỉ được gán một lần, ở đây là trong constructor |
| `static final int SHIP_FEE` | Một con số chung và cố định, gọi là hằng số (constant), tên viết hoa |

Khi phí ship tăng, bạn chỉ sửa đúng một dòng.

## Hàm static không dùng được trường của object

**Hàm `static` gọi qua tên class, không có object nào đi kèm nên không đọc được trường của object.**

`Integer.parseInt("20")` là một hàm như thế, không cần `new`. Khi tự viết hàm `static`, người mới hay gặp lỗi này:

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

Trong hàm không có `this`, trình biên dịch không biết lấy `total` của đơn nào. Hãy bỏ chữ `static` ở hàm, tạo một đơn `first` rồi gọi `first.printTotal()`.

Đừng thêm `static` vào trường để hết báo lỗi. Code biên dịch được nhưng chạy sai, ví dụ với tên khách:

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

Cả hai đơn dùng chung một biến `customer`, "Minh" gán sau đã ghi đè "Lan", và Java không báo lỗi. Trước khi gõ `static`, hãy tự hỏi: giá trị này mỗi object một khác, hay tất cả dùng chung?

## Từ khoá static trong public static void main

**Trước Java 25, `main` phải là `static` vì lúc chương trình bắt đầu chưa có object nào.**

Vì vậy code viết vài năm trước có `public static void main(String[] args)`, để Java gọi được qua tên class. Từ Java 25, nếu `void main()` không có `static`, Java tự tạo một object rồi gọi `main` trên object đó.

## Biến final không gán lại được, object vẫn sửa được

**`final` cấm gán lại biến, không cấm sửa các trường bên trong object.**

Bấm từng dòng để xem tiền trong ví vẫn đổi:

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

Biến kiểu object chỉ giữ tham chiếu, tức giá trị cho biết object nào. `wallet` luôn trỏ tới object `#1`, còn `balance` bên trong vẫn sửa được. Muốn `balance` cũng không đổi được thì khai báo chính trường đó là `final`.

## Tự làm

Cho mỗi đơn hàng một mã tăng dần, bắt đầu từ `DH1001`. Bạn cần quyết định trường nào là `static`, trường nào không.

## Tự kiểm tra

::::deep[Tạo 100 object `Order` thì có mấy `count`, mấy `number`?]
Một `count` và 100 `number`. `count` thuộc về class, còn mỗi object có một `number` riêng.
::::

::::deep[Vì sao trong hàm `static` không dùng được `this`?]
`this` là object đứng trước dấu chấm khi gọi. Hàm `static` thuộc về class, gọi được khi chưa có object nào, nên không có object nào để `this` trỏ tới.
::::

::::deep[`final int[] scores = {5, 7};` rồi `scores[0] = 9;` có được không?]
Được. `final` chỉ cấm gán mảng khác cho `scores`. Các ô bên trong mảng vẫn sửa được.
::::

## Khi phỏng vấn hỏi

:::interview[Trường static khác trường thường thế nào?]{level=junior}
**Trường `static` thuộc về class và chỉ có một bản, trường thường thì mỗi object một bản.**

`static` hợp với hằng số và hàm chỉ tính từ tham số, như `Integer.parseInt`. Trên server, một chương trình phục vụ nhiều người dùng cùng lúc. Nếu lưu dữ liệu riêng của một người vào trường `static`, người khác có thể thấy hoặc ghi đè dữ liệu đó.
:::
