---
title: Đóng gói
goal: Giữ cho object không bao giờ rơi vào trạng thái sai, dù code ở đâu gọi nó.
minutes: 15
---

Chiếc ví này có 100.000 đồng. Có người viết một dòng trừ đi 500.000:

```java run
class Wallet {
    int balance = 100000;
}

void main() {
    Wallet wallet = new Wallet();
    wallet.balance = wallet.balance - 500000;
    IO.println(wallet.balance);
}
```

```output
-400000
```

Ngoài đời không có cái ví nào còn âm 400.000, nhưng chương trình cứ thế chạy tiếp. Bạn thêm một câu `if` kiểm tra số dư là xong chỗ này. Khổ nỗi trong code có tới 20 chỗ trừ tiền, và bạn phải nhớ thêm đủ cả 20.

## Rút tiền thì ra quầy

Ngân hàng không để khách tự thò tay vào két. Khách nói số tiền, nhân viên xem số dư rồi mới đưa, nên lần rút nào cũng đi qua một chỗ biết luật. Chiếc ví cũng nên có một cái quầy như vậy:

```java run
class Wallet {
    private int balance = 100000;

    public boolean withdraw(int amount) {
        if (amount <= 0 || amount > balance) {
            return false;
        }
        balance = balance - amount;
        return true;
    }

    public int getBalance() {
        return balance;
    }
}

void main() {
    Wallet wallet = new Wallet();
    IO.println(wallet.withdraw(500000));
    IO.println(wallet.withdraw(30000));
    IO.println(wallet.getBalance());
}
```

```output
false
true
70000
```

Lần rút 500.000 bị từ chối, `withdraw` trả về `false` và số dư giữ nguyên. Lần rút 30.000 thì được.

Chữ `private` trước `balance` nghĩa là chỉ code trong class `Wallet` được đụng tới trường này. Chữ `public` trước hai hàm thì ngược lại, code ở đâu cũng gọi được. `getBalance` cho người ngoài xem số dư mà không sửa được, loại hàm này hay được gọi là getter. Còn `= 100000` ở chỗ khai báo là số tiền ví nào cũng có lúc mới tạo.

Object tự giữ dữ liệu của mình, ai muốn đổi thì phải đi qua hàm: cách làm đó tên là đóng gói (encapsulation).

Có quầy rồi thì cũng phải nghe câu trả lời của quầy. Viết `wallet.withdraw(500000);` rồi dòng sau in "Đã trả tiền" thì nó vẫn in, dù ví đã từ chối. Hãy viết `if (wallet.withdraw(500000)) { … }`. Vài bài nữa bạn học exception, một cách báo lỗi mà nơi gọi khó bỏ sót hơn.

## Ai đứng canh chữ private

Người canh là trình biên dịch. Code ở class khác đụng vào trường `private` thì nó không dịch, nên chương trình sai không có cơ hội chạy:

```java fails
class Wallet {
    private int balance = 100000;
}

class Main {
    void main() {
        Wallet wallet = new Wallet();
        wallet.balance = -400000;
    }
}
```

```output
error: balance has private access in Wallet
```

Để ý là lần này `main` nằm trong `class Main` riêng. Khi file chỉ có `void main()` trần, Java gói cả file vào một class lớn, và code trong cùng class lớn vẫn đụng được `private` của nhau. Bạn thử `wallet.balance = -400000` ở ví dụ phía trên thì sẽ thấy nó lọt. Dự án thật để mỗi class một file nên `private` chặn đúng như ở đây.

Không ghi `private` lẫn `public` thì chỉ code cùng package dùng được. Package là một nhóm class đặt chung thư mục, tên ghi ở dòng đầu file, ví dụ `package sochitieu;`. Class ở package khác muốn dùng thì nó phải `public`, rồi bạn `import` vào. Chương trình một file chưa cần tới.

## Tin được là ví không âm

Giờ ai hỏi "ví có khi nào âm không", bạn trả lời được mà không phải đọc cả chương trình. Chỉ `withdraw` sửa được `balance`, và nó không bao giờ trừ quá số đang có. Bấm từng dòng để xem lần rút đầu bị chặn ở đâu:

```java trace
class Wallet {
    private int balance = 100000;

    public boolean withdraw(int amount) {
        if (amount <= 0 || amount > balance) {
            return false;
        }
        balance = balance - amount;
        return true;
    }
}

void main() {
    Wallet wallet = new Wallet();
    boolean first = wallet.withdraw(500000);
    boolean second = wallet.withdraw(30000);
    IO.println(first + " " + second);
}
```

```output
false true
```

Nhưng chỉ cần thêm một hàm là mất hết:

```java run
class Wallet {
    private int balance = 100000;

    public void setBalance(int balance) {
        this.balance = balance;
    }

    public int getBalance() {
        return balance;
    }
}

void main() {
    Wallet wallet = new Wallet();
    wallet.setBalance(-400000);
    IO.println(wallet.getBalance());
}
```

```output
-400000
```

`setBalance` là một setter, đưa gì nó cũng ghi. Cửa đã khoá mà chìa thì phát cho mọi người. Nhiều công cụ tạo sẵn getter với setter cho mọi trường, bạn đừng bấm theo thói quen. Đặt hàm theo việc có thật ngoài đời, như `withdraw` hay `deposit` (nạp tiền), rồi kiểm tra luật ở trong đó.

## Tự làm

Viết hàm rút tiền cho một ví điện tử có ba luật. Ví phải từ chối lần rút sai và giữ nguyên số dư.

## Tự kiểm tra

::::deep[Vì sao có `private` rồi thì tìm lỗi "số dư sai" nhanh hơn?]
Chỉ code trong class `Wallet` sửa được `balance`. Bạn đọc một class thay vì lục cả chương trình.
::::

::::deep[Luật mới: mỗi lần rút tối đa 5 triệu. Phải sửa mấy chỗ?]
Một chỗ, trong `withdraw`. Nơi gọi không phải đổi, vì chúng đã nhận `true` hoặc `false` từ trước.
::::

::::deep[Có nên viết getter và setter cho mọi trường không?]
Không. Chỉ mở ra thứ bên ngoài thật sự cần. Setter không kiểm tra gì thì gần như để trường `public`.
::::

## Khi phỏng vấn hỏi

:::interview[Đóng gói là gì, vì sao cần?]{level=junior}
**Đóng gói là để object tự giữ dữ liệu và chỉ cho thay đổi qua những hàm có kiểm tra luật.**

Nhờ vậy object không rơi vào trạng thái sai, và luật nằm ở một chỗ nên dễ sửa. Để trường `private` chỉ là phương tiện. Thêm setter gán thẳng cho mọi trường thì luật vẫn bị bỏ qua.
:::
