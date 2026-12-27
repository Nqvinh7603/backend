---
title: Đóng gói
goal: Giữ cho object không bao giờ rơi vào trạng thái sai, dù code ở đâu gọi nó.
minutes: 15
---

Ví có 100.000 đồng, bạn trừ 500.000 đồng, và ví còn âm 400.000. Ngoài đời không có cái ví nào như vậy, nhưng chương trình vẫn chạy. Nếu có 20 chỗ trong code trừ tiền trong ví, bạn phải nhớ kiểm tra số dư đủ cả 20 chỗ.

## Nói dễ hiểu

**Đóng gói** (encapsulation) nghĩa là object tự giữ dữ liệu của nó. Code bên ngoài muốn thay đổi gì thì gọi hàm, và hàm đó kiểm tra trước khi làm.

Giống như rút tiền ở quầy ngân hàng. Bạn không tự thò tay vào két mà nói số tiền, nhân viên xem số dư rồi mới đưa. Mọi lần rút đều qua một chỗ biết luật.

## Viết thử

Khi trường để mở, ai cũng ghi vào được:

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

Giờ để ví tự giữ luật của nó:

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

- `private`: chỉ code trong class `Wallet` được đụng tới `balance`.
- `public`: code ở đâu cũng gọi được.
- `withdraw` trả về `false` khi từ chối, và lúc đó số dư giữ nguyên.
- `getBalance` cho xem số dư mà không cho sửa. Hàm kiểu này gọi là **getter**.
- `= 100000` ngay chỗ khai báo trường là giá trị mà ví nào cũng có lúc mới tạo.

## Bên trong máy

Người chặn bạn là trình biên dịch. Nó thấy code ở class khác đụng vào trường `private` thì từ chối, nên chương trình sai không có cơ hội chạy:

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

Ở đây `main` nằm trong `class Main` riêng, và điều đó quan trọng. Với file chỉ viết `void main()` trần, Java gói cả file vào một class lớn. Code trong cùng một class lớn vẫn đụng được `private` của nhau. Khi mỗi class một file như dự án thật, `private` chặn đúng như trên.

Lợi ích lớn nhất là bạn **chứng minh** được một điều. Chỉ `withdraw` sửa `balance`, và nó không trừ quá số dư. Vậy ví không thể âm. Muốn tin điều đó, bạn chỉ cần đọc một class. Bấm từng dòng để xem lần rút đầu bị từ chối và `balance` giữ nguyên.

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

Không ghi `private` hay `public` thì sao? Khi đó chỉ code cùng **package** dùng được. Package là một nhóm class đặt chung thư mục, ghi ở dòng đầu file, ví dụ `package sochitieu;`. Muốn dùng một class của package khác, class đó phải là `public`, rồi bạn `import` nó vào. Chương trình một file chưa cần package.

## Chỗ hay sai

**Trường `private` nhưng có hàm cho gán thẳng.**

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

Hàm này gọi là **setter**. Nó nhận gì cũng ghi, nên khoá cửa rồi mà vẫn đưa chìa cho mọi người. Hãy viết hàm theo việc có thật ngoài đời, như `withdraw` hay `deposit` (nạp tiền), và kiểm tra luật ở trong đó.

**Bỏ qua câu trả lời của hàm.** Viết `wallet.withdraw(500000);` rồi in "Đã trả tiền" ngay dòng sau thì vẫn in, dù ví đã từ chối. Hãy hỏi kết quả: `if (wallet.withdraw(500000)) { … }`. Vài bài nữa bạn học **exception**, cách báo lỗi mà nơi gọi khó bỏ sót hơn.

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
