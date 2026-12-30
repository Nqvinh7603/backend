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

Số dư không được âm, nhưng chương trình vẫn chạy tiếp mà không báo lỗi. Nếu trong code có 20 chỗ trừ tiền thì bạn phải nhớ thêm câu `if` kiểm tra vào đủ cả 20.

## Trường private buộc code rút tiền qua hàm withdraw

**Để `balance` là `private` thì mọi lần rút phải đi qua `withdraw`, nên câu `if` chỉ cần viết một lần.**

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

| Trong code | Nghĩa |
| --- | --- |
| `private` trước `balance` | Chỉ code trong class `Wallet` được đọc và sửa trường này |
| `public` trước hai hàm | Code ở đâu cũng gọi được |
| `getBalance` | Cho xem số dư mà không sửa được, gọi là getter |
| `= 100000` | Số tiền ví nào cũng có lúc mới tạo |

Object giữ dữ liệu ở dạng `private`, bên ngoài muốn thay đổi thì phải gọi hàm của object. Cách làm này tên là đóng gói (encapsulation).

Nơi gọi phải kiểm tra giá trị trả về: `if (wallet.withdraw(500000)) { … }`. Nếu không, dòng in "Đã trả tiền" ngay sau vẫn chạy dù ví đã từ chối. Vài bài nữa bạn học exception, cách báo lỗi khó bị bỏ sót hơn.

## Trình biên dịch báo lỗi khi class khác dùng trường private

**Code ở class khác đọc hoặc sửa trường `private` thì không biên dịch được, nên chương trình sai không chạy.**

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

| Ghi phía trước | Code nào dùng được |
| --- | --- |
| `private` | Cùng class |
| Không ghi gì | Cùng package |
| `public` | Ở đâu cũng được |

Ở đây `main` nằm trong `class Main` riêng. Nếu file viết thẳng `void main()`, Java đặt cả file vào một class lớn, và code trong đó vẫn dùng được trường `private` của nhau. Dự án thật thường để mỗi class một file nên không gặp chuyện này.

Package là một nhóm class đặt chung thư mục, tên ghi ở dòng đầu file, ví dụ `package sochitieu;`. Muốn dùng class từ package khác thì class đó phải `public` và bạn phải `import` nó. Chương trình một file chưa cần package.

## Hàm setter không kiểm tra làm mất tác dụng của private

**Một setter gán thẳng giá trị mà không kiểm tra thì số dư lại có thể âm, dù trường vẫn là `private`.**

Khi chỉ `withdraw` sửa `balance`, bạn đọc một class là biết chắc số dư không âm. Bấm từng dòng để xem lần rút đầu bị chặn ở đâu:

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

Thêm hàm `setBalance` thì điều đó không còn đúng:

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

`setBalance` là một setter, tức là hàm gán giá trị mới cho một trường. Đừng tạo setter cho mọi trường theo thói quen. Hãy đặt tên hàm theo việc người dùng thật sự làm, như `withdraw` hay `deposit` (nạp tiền), và kiểm tra luật trong hàm đó.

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
