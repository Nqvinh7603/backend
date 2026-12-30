---
title: Tham chiếu và null
goal: Biết lúc nào hai biến cùng chỉ một object, và vì sao có lỗi NullPointerException.
minutes: 15
---

Lan có 100 nghìn trong ví. Bạn gán ví đó sang biến khác để tính thử mua ly trà sữa 30 nghìn. Tính xong, ví thật của Lan cũng mất 30 nghìn, và không dòng nào báo lỗi.

## Gán biến int chép giá trị, gán biến object chép tham chiếu

**Biến `int` chứa con số. Biến object chỉ chứa địa chỉ của object.**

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

| Lệnh | Thứ được chép | Sửa biến mới thì biến cũ |
| --- | --- | --- |
| `int b = a` | Con số 100 | Giữ nguyên |
| `Wallet copy = lan` | Tham chiếu (reference), tức địa chỉ của object | Đổi theo |

`new Wallet()` chỉ chạy một lần nên chỉ có một ví. Muốn tính thử mà không đụng ví thật, hãy `new` một ví thứ hai rồi chép từng trường sang.

`int`, `long`, `double`, `boolean`, `char` chứa thẳng giá trị, gọi là kiểu nguyên thuỷ (primitive type).

## Truyền object vào hàm là truyền bản chép của tham chiếu

**Hàm nhận bản chép của địa chỉ, nên vẫn sửa được object gốc.**

Bấm từng dòng và nhìn số `#`. Hai biến cùng số là đang chỉ tới một object.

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

| Vùng nhớ | Chứa gì | Khi hàm `spend` chạy xong |
| --- | --- | --- |
| Stack | Biến của từng hàm | Biến `wallet` mất |
| Heap | Object | Object ví vẫn còn, vì `lan` đang chỉ tới nó |

## Toán tử == so sánh tham chiếu của hai object

**`==` hỏi "có phải cùng một object không", nó không so các trường bên trong.**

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

`first` và `second` tạo từ hai lần `new` nên khác nhau, dù số dư đều là 0. `String` cũng là object, vì vậy so chuỗi phải dùng `equals`.

## Biến mang giá trị null và lỗi NullPointerException

**`null` là biến chưa chỉ tới object nào. Đọc trường qua nó thì chương trình dừng.**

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

1. Nhìn biến đứng trước dấu chấm, ở đây là `wallet`.
2. Lần ngược lên xem đáng lẽ nó được gán ở đâu.
3. Sửa ở chỗ quên gán. Thêm `if (wallet != null)` chỉ làm lỗi không hiện nữa.

## Tự làm

Cho một chương trình tính giá thử cho khách. Nó đang làm sai đơn hàng gốc vì hai biến cùng chỉ tới một object. Sửa để đơn gốc giữ nguyên.

## Tự kiểm tra

::::deep[Sau `Wallet b = a; b = new Wallet();`, sửa `b.balance` có làm `a` đổi không?]
Không. Lệnh thứ hai cho `b` chỉ tới một object mới, còn `a` vẫn chỉ tới object cũ. Gán lại biến khác với sửa object mà biến chỉ tới.
::::

::::deep[Hàm nhận một `int` rồi cộng 10 vào nó. Biến ở nơi gọi có đổi không, vì sao?]
Không. Hàm nhận một bản chép của con số và chỉ sửa bản chép đó. Muốn lấy kết quả ra thì hàm phải `return`.
::::

::::deep[Không còn biến, trường hay ô mảng nào chỉ tới một object thì sao?]
Chương trình không còn cách nào dùng nó nữa. Bộ dọn rác (garbage collector) của Java được phép thu hồi vùng nhớ đó và tự chọn thời điểm, bạn không phải tự xoá.
::::

## Khi phỏng vấn hỏi

:::interview[Java truyền tham trị hay tham chiếu?]{level=junior}
**Java luôn truyền tham trị: hàm nhận một bản chép của giá trị trong biến.**

Với kiểu nguyên thuỷ như `int`, đó là chính con số. Với object, đó là tham chiếu, nên hàm sửa được bên trong object nhưng không thể làm biến ở nơi gọi chỉ sang object khác. Nên kèm một ví dụ: viết `wallet = new Wallet()` trong hàm thì biến ở bên ngoài vẫn chỉ tới ví cũ.
:::
