---
title: Tham chiếu và null
goal: Biết lúc nào hai biến cùng chỉ một object, và vì sao có lỗi NullPointerException.
minutes: 15
---

Lan có 100 nghìn trong ví và muốn biết mua xong ly trà sữa 30 nghìn thì còn bao nhiêu. Chỉ là tính thử, nên bạn gán ví của Lan sang một biến khác rồi trừ trên biến đó. Tính xong, nhìn lại ví thật: cũng mất 30 nghìn.

Không dòng nào báo lỗi. Muốn hiểu vì sao, bạn cần biết một biến thật sự chứa gì.

## Gán biến int chép giá trị, gán biến object chép tham chiếu

Đặt hai lần gán cạnh nhau, một lần với `int`, một lần với `Wallet`:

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

`int b = a` chép con số 100, sau đó `a` và `b` độc lập với nhau. Với `int`, `long`, `double`, `boolean`, `char`, biến chứa luôn giá trị. Nhóm này gọi là kiểu nguyên thuỷ (primitive type).

Biến kiểu object thì chỉ chứa tham chiếu (reference), tức là thông tin cho biết object nằm ở đâu trong bộ nhớ, giống như một địa chỉ. `Wallet copy = lan` chép tham chiếu đó sang biến `copy`, còn object `Wallet` vẫn chỉ có một. Hai biến cùng chỉ tới object này, nên sửa `balance` qua `copy` thì đọc qua `lan` cũng thấy số mới.

Muốn biết có mấy object `Wallet` thì đếm số lần `new Wallet()` chạy. Ở đây chạy đúng một lần. Vậy để tính thử mà không sửa ví thật, bạn phải dùng `new` tạo một ví thứ hai rồi chép từng trường sang.

## Truyền object vào hàm là truyền bản chép của tham chiếu

Bài về hàm nói rằng Java chép giá trị vào tham số, nên hàm không sửa được biến của bạn. Thử với một object xem còn đúng không. Bấm từng dòng và nhìn số `#`, hai biến cùng số là đang chỉ tới một object.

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

Java vẫn chép giá trị vào tham số. Nhưng giá trị trong `copy` là một tham chiếu, nên biến `wallet` của hàm nhận bản chép của tham chiếu đó và chỉ tới cùng một object. Vì vậy hàm sửa được `balance` bên trong ví.

Trong khung trên, các biến và object nằm ở hai vùng nhớ. Biến nằm ở stack: mỗi hàm đang chạy có một phần riêng trong đó, hàm chạy xong thì phần đó bị bỏ. Object nằm ở heap, và được giữ lại chừng nào chương trình còn tới được nó từ một biến đang dùng. Khi `spend` kết thúc, biến `wallet` mất, còn object ví thì vẫn còn.

## Toán tử == so sánh tham chiếu của hai object

Tạo hai ví đều có 0 đồng rồi so sánh bằng `==`:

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

`==` kiểm tra hai biến có chỉ tới cùng một object không, nó không so các trường bên trong. `first` và `second` tạo từ hai lần `new` nên là hai object khác nhau, dù số dư bằng nhau. `String` cũng là object, đó là lý do bạn đã học so chuỗi bằng `equals`.

## Biến mang giá trị null và lỗi NullPointerException

Biến kiểu object có thể không chỉ tới object nào. Giá trị đó viết là `null`. Đọc một trường hay gọi một hàm qua biến đang là `null` thì gặp lỗi này, và người đi làm lâu năm vẫn gặp:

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

Thông báo cho biết chương trình đang định đọc `balance` thì không có object nào để đọc. Nhìn biến đứng trước dấu chấm, rồi lần ngược lên xem đáng lẽ nó được gán ở đâu. Nhiều người chữa bằng cách thêm `if (wallet != null)` cho hết báo lỗi. Làm vậy thì lỗi không hiện nữa, nhưng chỗ quên gán vẫn chưa được sửa.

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
