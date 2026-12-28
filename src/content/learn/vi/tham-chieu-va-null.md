---
title: Tham chiếu và null
goal: Biết lúc nào hai biến cùng chỉ một object, và vì sao có lỗi NullPointerException.
minutes: 15
---

Lan có 100 nghìn trong ví và muốn biết mua xong ly trà sữa 30 nghìn thì còn bao nhiêu. Chỉ là tính thử, nên bạn chép ví của Lan sang một biến khác rồi trừ trên bản chép. Tính xong, nhìn lại ví thật: cũng mất 30 nghìn.

Không dòng nào báo lỗi. Chuyện này chỉ hiểu được khi biết biến thật sự đang giữ cái gì.

## Chép số và chép ví

Đặt hai lần chép cạnh nhau, một lần với `int`, một lần với `Wallet`:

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

`int b = a` chép con số 100, sau đó `a` và `b` không còn dính gì tới nhau. Với `int`, `long`, `double`, `boolean`, `char`, biến giữ luôn giá trị. Nhóm này gọi là kiểu nguyên thuỷ (primitive type).

Biến kiểu object thì chỉ giữ địa chỉ, cho biết object nằm ở đâu trong bộ nhớ. Địa chỉ đó gọi là tham chiếu (reference). `Wallet copy = lan` chép địa chỉ sang một tờ giấy thứ hai, nhưng nhà thì vẫn một căn. Ai theo tờ nào tới sơn lại cửa, người kia tới sau cũng thấy cửa mới.

Muốn đếm có mấy cái ví thì đếm số lần `new Wallet()` chạy. Ở đây chạy đúng một lần. Vậy để tính thử mà không đụng ví thật, bạn phải `new` một ví thứ hai rồi chép từng trường sang.

## Đưa ví cho một hàm

Bài về hàm nói rằng Java chép giá trị vào tham số, nên hàm không sửa được biến của bạn. Thử với một object xem còn đúng không. Bấm từng dòng và nhìn số `#`, hai biến cùng số là đang chỉ vào một object.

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

Vẫn đúng là chép. Có điều thứ nằm trong `copy` là địa chỉ, nên biến `wallet` của hàm nhận được một bản chép của địa chỉ và dẫn tới đúng cái ví đó. Hàm sửa được bên trong ví là vì vậy.

Trong khung trên, các biến và object nằm ở hai vùng nhớ. Biến ở stack, mỗi hàm đang chạy có một ngăn, hàm xong thì bỏ ngăn. Object ở heap, và được giữ lại chừng nào chương trình còn đường đi tới nó từ một biến đang dùng. Khi `spend` kết thúc, biến `wallet` mất, còn cái ví thì không.

## Hai ví giống hệt nhau

Hai ví đều có 0 đồng, dùng `==` để so thì ra gì?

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

`==` so hai tờ giấy xem có ghi cùng một địa chỉ không, nó không vào nhà xem đồ đạc. `first` và `second` là hai lần `new` nên là hai địa chỉ. `String` cũng là object, đó là lý do bạn đã học so chuỗi bằng `equals`.

## Tờ giấy chưa ghi địa chỉ

Biến kiểu object có thể chưa chỉ tới đâu cả. Giá trị đó viết là `null`. Đi theo một tờ giấy trắng thì gặp lỗi này, và người đi làm lâu năm vẫn gặp:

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

Máy nói nó đang định đọc `balance` thì phát hiện không có object nào. Nhìn biến đứng trước dấu chấm, rồi lần ngược lên xem đáng lẽ nó được gán ở đâu. Nhiều người chữa bằng cách thêm `if (wallet != null)` cho hết báo lỗi. Làm vậy thì chương trình im, còn chỗ quên gán vẫn nằm đó.

## Tự làm

Cho một chương trình tính giá thử cho khách. Nó đang làm hỏng đơn hàng gốc vì hai biến cùng chỉ một object. Sửa để đơn gốc giữ nguyên.

## Tự kiểm tra

::::deep[Sau `Wallet b = a; b = new Wallet();`, sửa `b.balance` có làm `a` đổi không?]
Không. Lệnh thứ hai cho `b` một địa chỉ mới, còn `a` vẫn giữ địa chỉ cũ. Gán lại biến khác với sửa object mà biến chỉ tới.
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

Với kiểu nguyên thuỷ như `int`, thứ đó là chính giá trị. Với object, thứ đó là tham chiếu, nên hàm sửa được bên trong object nhưng không thể bắt biến ở nơi gọi trỏ sang object khác. Nên kèm một ví dụ: viết `wallet = new Wallet()` trong hàm thì biến ở bên ngoài vẫn chỉ vào ví cũ.
:::
