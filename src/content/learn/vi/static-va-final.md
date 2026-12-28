---
title: static và final
goal: Biết thứ gì thuộc về class, thứ gì thuộc về từng object, và khoá lại thứ không được đổi.
minutes: 14
---

Quán của bạn muốn đơn hàng tự có số: đơn 1, đơn 2, đơn 3. Bạn thử thêm trường `count` vào class `Order`, mỗi lần tạo đơn thì cộng 1. Chạy thử, đơn nào cũng mang số 1, vì mỗi object mới có một `count` riêng, bắt đầu lại từ 0.

Muốn đếm đúng, mọi đơn phải dùng chung một biến đếm. Từ khoá `static` làm được việc đó.

## Trường static dùng chung cho mọi object của class

Với các trường bạn viết từ đầu tới giờ, mỗi object giữ một bản riêng. Thêm chữ `static` phía trước thì trường đó chỉ có một bản, mọi object của class dùng chung:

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

`static int count` thuộc về class `Order`, không thuộc riêng đơn nào, nên đơn sau đếm tiếp từ đơn trước. Vì thế ta gọi nó qua tên class: `Order.count`. Tạo xong hai đơn, bộ nhớ trông như sau:

```text
class Order    SHIP_FEE = 15000    count = 2      (một bản)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

Các trường còn lại có chữ `final`, nghĩa là chỉ được gán một lần. `number` và `total` được gán trong constructor rồi giữ nguyên, nên không ai đổi được số của một đơn đã tạo. `SHIP_FEE` vừa `static` vừa `final`, tức là một con số chung và cố định. Người ta gọi nó là hằng số (constant) và viết hoa tên. Khi phí ship tăng lên 18.000, bạn chỉ sửa đúng một dòng.

## Hàm static không dùng được trường của object

Hàm cũng gắn `static` được, và bạn đã dùng một hàm như thế: `Integer.parseInt("20")` gọi thẳng qua tên class, không cần `new` gì cả. Khi tự viết hàm `static`, người mới hay gặp lỗi này:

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

Gọi `Order.printTotal()` thì trước dấu chấm là tên class, không có object nào, nên trong hàm cũng không có `this`. Trình biên dịch không biết phải lấy `total` của đơn nào nên báo lỗi. Hàm này cần dữ liệu của một đơn cụ thể, vậy hãy bỏ chữ `static` ở hàm, tạo một đơn `first` rồi gọi `first.printTotal()`.

Có người sửa theo cách khác: thêm `static` vào trường để hết báo lỗi. Code biên dịch được nhưng chạy sai. Ví dụ với trường tên khách:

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

Đơn của Lan cũng in ra tên Minh. Cả hai đơn dùng chung một biến `customer`, và giá trị "Minh" gán sau đã ghi đè "Lan". Java không báo lỗi trong trường hợp này, nên trước khi gõ `static` hãy tự hỏi: giá trị này mỗi object một khác, hay tất cả dùng chung?

## Từ khoá static trong public static void main

Mở code viết vài năm trước, bạn sẽ gặp `public static void main(String[] args)`. Lúc chương trình vừa bắt đầu, chưa có object nào của class, nên trước Java 25 `main` phải là `static` để Java gọi được qua tên class. Từ Java 25, nếu `void main()` không có `static`, Java tự tạo một object rồi gọi `main` trên object đó.

## Biến final không gán lại được, object vẫn sửa được

Biến `wallet` dưới đây là `final`, vậy mà tiền trong ví vẫn đổi. Bấm từng dòng để xem:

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

Từ đầu tới cuối, `wallet` luôn trỏ tới object `#1`. Như ở bài Tham chiếu, biến kiểu object chỉ giữ tham chiếu, tức giá trị cho biết object nào. `final` cấm gán tham chiếu khác cho `wallet`, còn các trường bên trong object vẫn sửa được. Muốn `balance` cũng không đổi được thì khai báo chính trường đó là `final`.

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
