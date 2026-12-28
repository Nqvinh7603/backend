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

Số dư của ví không được âm, nhưng chương trình vẫn chạy tiếp mà không báo lỗi. Bạn thêm một câu `if` kiểm tra số dư là sửa được chỗ này. Nhưng nếu trong code có 20 chỗ trừ tiền thì bạn phải nhớ thêm `if` vào đủ cả 20 chỗ.

## Trường private buộc code rút tiền qua hàm withdraw

Cách chắc chắn hơn là không cho code bên ngoài sửa `balance` trực tiếp. Class `Wallet` có một hàm `withdraw` để rút tiền, hàm này kiểm tra số dư rồi mới trừ. Mọi lần rút đều phải gọi nó, nên câu `if` chỉ cần viết một lần:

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

Chữ `private` trước `balance` nghĩa là chỉ code trong class `Wallet` được đọc và sửa trường này. Chữ `public` trước hai hàm thì ngược lại, code ở đâu cũng gọi được. `getBalance` cho người ngoài xem số dư mà không sửa được, loại hàm này hay được gọi là getter. Còn `= 100000` ở chỗ khai báo là số tiền ví nào cũng có lúc mới tạo.

Object giữ dữ liệu của mình ở dạng `private`, code bên ngoài muốn thay đổi thì phải gọi hàm của object. Cách làm này tên là đóng gói (encapsulation).

Nơi gọi `withdraw` phải kiểm tra giá trị nó trả về. Nếu bạn viết `wallet.withdraw(500000);` rồi dòng sau in "Đã trả tiền" thì câu đó vẫn được in, dù ví đã từ chối. Hãy viết `if (wallet.withdraw(500000)) { … }`. Vài bài nữa bạn học exception, một cách báo lỗi mà nơi gọi khó bỏ sót hơn.

## Trình biên dịch báo lỗi khi class khác dùng trường private

Trình biên dịch kiểm tra quy tắc `private`. Khi code ở class khác đọc hoặc sửa một trường `private`, nó báo lỗi và không biên dịch, nên chương trình sai không chạy được:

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

Lần này `main` nằm trong `class Main` riêng. Khi file viết thẳng `void main()` mà không có class bao ngoài, Java tự đặt cả file vào một class lớn, và code trong cùng class lớn đó vẫn dùng được trường `private` của nhau. Bạn thử `wallet.balance = -400000` ở ví dụ phía trên thì chương trình vẫn chạy, không báo lỗi. Dự án thật thường để mỗi class một file, nên `private` chặn đúng như ở đây.

Không ghi `private` lẫn `public` thì chỉ code cùng package dùng được. Package là một nhóm class đặt chung thư mục, tên ghi ở dòng đầu file, ví dụ `package sochitieu;`. Muốn dùng một class từ package khác thì class đó phải là `public`, và bạn phải `import` nó. Chương trình một file chưa cần tới package.

## Hàm setter không kiểm tra làm mất tác dụng của private

Trong class `Wallet` ở trên, chỉ `withdraw` sửa `balance`, và nó không bao giờ trừ quá số đang có. Bạn chỉ cần đọc class này là biết chắc số dư không âm. Bấm từng dòng để xem lần rút đầu bị chặn ở đâu:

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

Nhưng chỉ cần thêm một hàm như `setBalance` dưới đây là số dư lại có thể âm:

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

`setBalance` là một setter, tức là hàm gán giá trị mới cho một trường. Nó không kiểm tra gì, nên code ở đâu cũng đặt được số dư âm, dù `balance` vẫn là `private`. Nhiều công cụ tạo sẵn getter và setter cho mọi trường, bạn đừng tạo theo thói quen. Hãy đặt tên hàm theo việc người dùng thật sự làm, như `withdraw` hay `deposit` (nạp tiền), và kiểm tra luật trong hàm đó.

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

Nhờ vậy object không rơi vào trạng thái sai, và luật nằm ở một chỗ nên dễ sửa. Chỉ để trường `private` thì chưa đủ. Nếu thêm setter gán thẳng cho mọi trường thì luật vẫn bị bỏ qua.
:::
