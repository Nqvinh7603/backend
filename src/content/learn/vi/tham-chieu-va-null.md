---
title: Tham chiếu và null
goal: Biết lúc nào hai biến cùng chỉ một object, và vì sao có lỗi NullPointerException.
minutes: 15
---

Bạn chép ví của Lan sang một biến khác để thử trừ tiền. Thử xong, ví thật của Lan cũng bị trừ. Code không báo lỗi gì, nên chuyện này rất khó tìm ra nếu bạn chưa biết biến thật sự giữ cái gì.

## Nói dễ hiểu

Với `int`, `long`, `double`, `boolean`, `char`, biến giữ **chính giá trị**. Chúng thuộc nhóm **kiểu nguyên thuỷ** (primitive type). Với object, biến chỉ giữ **tham chiếu** (reference): một chỉ dẫn cho biết object nằm ở đâu trong bộ nhớ.

Tham chiếu giống tờ giấy ghi địa chỉ nhà. Chép địa chỉ sang tờ thứ hai thì bạn có hai tờ giấy, nhưng vẫn chỉ có một ngôi nhà. Ai theo tờ nào mà sơn lại cửa, người kia tới cũng thấy cửa mới.

`null` là tờ giấy còn trắng: biến có đó, nhưng chưa chỉ tới object nào.

## Viết thử

```java run
class Wallet {
    String owner;
    int balance;
}

void main() {
    int a = 100;
    int b = a;
    b = b - 30;
    IO.println("a = " + a + ", b = " + b);

    Wallet lan = new Wallet();
    lan.owner = "Lan";
    lan.balance = 100;
    Wallet copy = lan;
    copy.balance = copy.balance - 30;
    IO.println("lan = " + lan.balance + ", copy = " + copy.balance);
}
```

```output
a = 100, b = 70
lan = 70, copy = 70
```

`int b = a` chép con số, nên `a` không đổi. `Wallet copy = lan` chỉ chép địa chỉ, nên `lan` và `copy` cùng nhìn một cái ví. Mỗi lần `new Wallet()` chạy mới có thêm một cái ví. Ở đây nó chạy đúng một lần, nên chỉ có một ví.

## Bên trong máy

Bộ nhớ của chương trình có hai vùng bạn cần biết:

- **Stack**: mỗi hàm đang chạy có một ngăn riêng, giữ các biến của hàm đó. Hàm xong thì ngăn bị bỏ đi.
- **Heap**: nơi chứa các object. Object được giữ lại chừng nào chương trình còn đường đi tới nó, bắt đầu từ một biến đang dùng.

Bấm từng dòng và nhìn số `#`. Hai biến có cùng số `#` là hai biến chỉ vào một object.

```java trace
class Wallet {
    int balance;
}

void spend(Wallet wallet, int amount) {
    wallet.balance = wallet.balance - amount;
}

void main() {
    Wallet lan = new Wallet();
    lan.balance = 100;
    Wallet copy = lan;
    spend(copy, 30);
    IO.println(lan.balance);
}
```

```output
70
```

Khi gọi `spend(copy, 30)`, Java **chép** thứ nằm trong biến `copy` sang biến `wallet` của hàm. Thứ nằm trong `copy` là địa chỉ, nên `wallet` cũng dẫn tới đúng cái ví đó. Vì vậy hàm sửa được object của bạn, dù Java luôn truyền bằng cách chép.

## Chỗ hay sai

**Gọi qua một biến `null`.** Lỗi này rất hay gặp, cả khi đã đi làm:

```java fails
class Wallet {
    int balance;
}

void main() {
    Wallet wallet = null;
    IO.println(wallet.balance);
}
```

```output
java.lang.NullPointerException
Cannot read field "balance"
```

Tờ giấy trắng thì không dẫn tới ngôi nhà nào, nên máy không có gì để đọc. Thông báo nói rõ nó định đọc `balance`. Hãy tìm ngược lên xem biến đứng trước dấu chấm đáng lẽ được gán ở đâu. Thêm `if (wallet != null)` ở khắp nơi chỉ giấu lỗi đi.

**So sánh hai object bằng `==`.** Dấu `==` hỏi "hai biến có dẫn tới cùng một object không", không hỏi "bên trong có giống nhau không".

```java run
class Wallet {
    int balance;
}

void main() {
    Wallet first = new Wallet();
    Wallet second = new Wallet();
    Wallet third = first;
    IO.println(first == second);
    IO.println(first == third);
}
```

```output
false
true
```

Hai ví đều có 0 đồng nhưng là hai object khác nhau. `String` cũng là object, vì thế bạn đã học so chuỗi bằng `equals`.

## Tự làm

Cho một chương trình tính giá thử cho khách. Nó đang làm hỏng đơn hàng gốc vì hai biến cùng chỉ một object. Sửa để đơn gốc giữ nguyên.

## Tự kiểm tra

::::deep[Sau `Wallet b = a; b = new Wallet();`, sửa `b.balance` có làm `a` đổi không?]
Không. Lệnh thứ hai cho `b` một địa chỉ mới, còn `a` vẫn giữ địa chỉ cũ. Gán lại **biến** khác với sửa **object** mà biến chỉ tới.
::::

::::deep[Hàm nhận một `int` rồi cộng 10 vào nó. Biến ở nơi gọi có đổi không, vì sao?]
Không. Hàm nhận một bản chép của con số và chỉ sửa bản chép đó. Muốn lấy kết quả ra thì hàm phải `return`.
::::

::::deep[Không còn biến, trường hay ô mảng nào chỉ tới một object thì sao?]
Chương trình không còn cách nào dùng nó nữa. Bộ dọn rác (garbage collector) của Java được phép thu hồi chỗ nhớ đó và tự chọn lúc làm, bạn không phải tự xoá.
::::

## Khi phỏng vấn hỏi

:::interview[Java truyền tham trị hay tham chiếu?]{level=junior}
**Java luôn truyền tham trị: hàm nhận một bản chép của thứ nằm trong biến.**

Với kiểu nguyên thuỷ như `int`, thứ đó là chính giá trị. Với object, thứ đó là tham chiếu, nên hàm sửa được bên trong object nhưng không thể bắt biến ở nơi gọi trỏ sang object khác. Kể được ví dụ `wallet = new Wallet()` trong hàm không ảnh hưởng bên ngoài là người hỏi biết bạn hiểu thật.
:::
