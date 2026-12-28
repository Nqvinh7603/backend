---
title: static và final
goal: Biết thứ gì thuộc về class, thứ gì thuộc về từng object, và khoá lại thứ không được đổi.
minutes: 14
---

Quán của bạn muốn đơn hàng tự có số: đơn 1, đơn 2, đơn 3. Nghe thì chỉ cần thêm trường `count` vào class `Order`, tạo đơn nào thì cộng 1. Chạy thử, đơn nào cũng mang số 1. Object mới nào cũng có một `count` của riêng nó, bắt đầu lại từ 0.

Số đếm này phải nằm ở một chỗ mà mọi đơn cùng nhìn vào.

## Vở của từng bạn, bảng của cả lớp

Trong lớp học, mỗi bạn có một quyển vở riêng, còn bảng thì chung. Các trường bạn viết từ đầu tới giờ là vở. Thêm chữ `static` phía trước thì trường đó thành cái bảng:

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

`static int count` chỉ có một bản, thuộc về class `Order` chứ không thuộc đơn nào, nên đơn sau đếm tiếp từ đơn trước. Vì thế ta gọi nó qua tên class: `Order.count`. Tạo xong hai đơn, bộ nhớ trông như sau:

```text
class Order    SHIP_FEE = 15000    count = 2      (một bản)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

Hai chỗ còn lại có chữ `final`, nghĩa là chỉ được gán một lần. `number` được gán trong constructor rồi giữ nguyên, không ai đổi số của một đơn đã in. `SHIP_FEE` vừa `static` vừa `final`, tức là một con số chung và cố định. Người ta gọi nó là hằng số (constant) và viết hoa tên. Mai phí ship lên 18.000 thì sửa đúng một dòng.

## Hàm static không biết đơn nào

Hàm cũng gắn `static` được, và bạn đã dùng một hàm như thế: `Integer.parseInt("20")` gọi thẳng qua tên class, không cần `new` gì cả. Nhưng tự viết thì dễ vấp chỗ này:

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

Gọi `Order.printTotal()` thì trước dấu chấm là tên class, không có object nào, nên trong hàm cũng không có `this`. Máy hỏi lại: `total` của đơn nào? Hàm này cần dữ liệu của một đơn cụ thể, vậy bỏ chữ `static` ở hàm đi rồi gọi `first.printTotal()`.

Có người chữa ngược lại, thêm `static` vào trường cho hết báo lỗi. Biên dịch được thật, nhưng xem chuyện gì xảy ra với tên khách:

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

Đơn của Lan biến thành đơn của Minh. Chỉ có một cái bảng, Minh viết sau nên đè lên. Lỗi kiểu này không ai báo cho bạn, nên trước khi gõ `static` hãy tự hỏi: giá trị này mỗi object một khác, hay tất cả dùng chung?

## Dòng main dài ngoằng trong code cũ

Mở code viết vài năm trước, bạn sẽ gặp `public static void main(String[] args)`. Giờ thì đọc được chữ `static` ở đó rồi. Lúc chương trình vừa bắt đầu, chưa có object nào cả, nên trước Java 25 `main` phải là `static` để máy gọi được qua tên class. Từ Java 25, gặp `void main()` không có `static` thì máy tự tạo một object rồi gọi `main` trên đó.

## Khoá final chặt tới đâu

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

`wallet` dẫn tới `#1` từ đầu tới cuối. Nhớ tờ giấy ghi địa chỉ ở bài Tham chiếu: `final` cấm ghi địa chỉ khác lên giấy, còn nhà thì ai tới vẫn sơn lại được. Muốn cả object không đổi thì các trường bên trong nó cũng phải là `final`.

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
