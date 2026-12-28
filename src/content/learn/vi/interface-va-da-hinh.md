---
title: Interface và đa hình
goal: Thêm một cách làm mới mà không phải sửa code đang dùng nó.
minutes: 18
---

Quán giảm giá theo hai kiểu: khách quen bớt 10%, khách mới bớt thẳng 20.000 đồng. Hàm tính tiền có một câu `if` cho mỗi kiểu, chạy tốt. Rồi tới 8/3 thêm một kiểu, Trung thu thêm kiểu nữa, và lần nào bạn cũng phải mở hàm tính tiền ra sửa. Có lần sửa kiểu Trung thu mà làm hỏng luôn kiểu khách quen.

Hàm tính tiền đâu cần biết giảm kiểu gì. Nó chỉ cần đưa tổng vào và nhận lại số phải trả.

## Một cái ổ cắm cho mọi kiểu giảm giá

Ổ điện trên tường không quan tâm bạn cắm quạt hay nồi cơm, phích vừa là có điện. Trong Java, cái ổ đó là `interface`:

```java run
interface Discount {
    int apply(int total);
}

record PercentOff(int percent) implements Discount {
    @Override
    public int apply(int total) {
        return total - total * percent / 100;
    }
}

record AmountOff(int amount) implements Discount {
    @Override
    public int apply(int total) {
        if (amount > total) {
            return 0;
        }
        return total - amount;
    }
}

void checkout(int total, Discount discount) {
    IO.println("Phải trả: " + discount.apply(total));
}

void main() {
    checkout(300000, new PercentOff(10));
    checkout(300000, new AmountOff(20000));
}
```

```output
Phải trả: 270000
Phải trả: 280000
```

`Discount` chỉ ghi một câu: ai muốn làm kiểu giảm giá thì phải có hàm `apply`, nhận tổng tiền và trả ra một số `int`. Dòng đó kết thúc bằng dấu `;` và không có thân hàm, vì interface chỉ nói cần gì, chưa nói làm ra sao.

`PercentOff` và `AmountOff` ghi `implements Discount` để nhận lời, rồi mỗi bên viết `apply` theo cách của mình. Ở đây là record, class thường cũng làm y như vậy. Còn `checkout` nhận tham số kiểu `Discount`, nên đưa object nào đã nhận lời vào cũng được. Trung thu này bạn viết thêm một class mới và không đụng vào `checkout`.

Nhận lời rồi mà quên viết hàm thì máy nhắc:

```java fails
interface Discount {
    int apply(int total);
}

record AmountOff(int amount) implements Discount {
}

void main() {
    Discount discount = new AmountOff(20000);
}
```

```output
error: AmountOff is not abstract and does not override abstract method apply(int) in Discount
```

Câu này dài, đọc phần cuối là đủ: thiếu `apply(int)` mà `Discount` yêu cầu.

Viết hàm rồi nhưng thiếu chữ `public` cũng không qua:

```java fails
interface Discount {
    int apply(int total);
}

record AmountOff(int amount) implements Discount {
    int apply(int total) {
        return total - amount;
    }
}

void main() {
    Discount discount = new AmountOff(20000);
}
```

```output
attempting to assign weaker access privileges; was public
```

Hàm khai trong interface như trên mặc định là `public`, dù bạn không ghi ra. Bên thực hiện không được giấu bớt, nên phải viết `public int apply`. Dòng `@Override` phía trên hàm thì không bắt buộc, nhưng cứ viết: nó nói với trình biên dịch rằng hàm này để thực hiện lời hứa, lỡ gõ sai tên là bị báo ngay.

## Một dòng gọi, hai hàm chạy

Trong `checkout` có đúng một dòng `discount.apply(total)`, mà chương trình có tới hai hàm `apply`. Xem máy chọn thế nào. Bấm từng dòng và để ý `this` mỗi lần vào `apply()` là object loại gì.

```java trace
interface Discount {
    int apply(int total);
}

record PercentOff(int percent) implements Discount {
    @Override
    public int apply(int total) {
        return total - total * percent / 100;
    }
}

record AmountOff(int amount) implements Discount {
    @Override
    public int apply(int total) {
        return total - amount;
    }
}

void main() {
    Discount[] discounts = {new PercentOff(10), new AmountOff(20000)};
    for (int i = 0; i < discounts.length; i++) {
        int price = discounts[i].apply(300000);
        IO.println(price);
    }
}
```

```output
270000
280000
```

Lúc biên dịch, máy chỉ biết biến có kiểu `Discount`. Nó kiểm tra kiểu này có hứa hàm `apply` không, có thì cho qua. Tới lúc chạy nó mới nhìn object thật. Object nào trong bộ nhớ cũng ghi mình thuộc class nào, máy lần theo đó mà gọi `apply` của đúng class ấy.

Không chọn sớm hơn được, vì cùng một dòng code mà vòng đầu gặp `PercentOff`, vòng sau gặp `AmountOff`. Ở quán thật thì còn tuỳ khách nhập mã gì. Cách chọn hàm này tên là dynamic dispatch. Còn việc một lời gọi mà mỗi object làm theo cách của nó thì gọi là đa hình (polymorphism).

## Đừng tách sớm quá

Học xong bài này dễ sinh tật tạo interface cho mọi thứ. Quán mới có một kiểu giảm giá thì một class là đủ, thêm interface thì muốn đọc một việc phải mở hai file. Đợi kiểu thứ hai xuất hiện rồi tách, lúc đó bạn cũng biết rõ hai bên giống nhau ở chỗ nào.

## Tự làm

Thêm kiểu giảm giá hay gặp trên các app: giảm theo phần trăm nhưng có mức tối đa. Phần code áp dụng giảm giá đã chạy đúng, bạn không phải sửa nó.

## Tự kiểm tra

::::deep[`Discount d = new PercentOff(10);` rồi gọi `d.percent()` thì sao, và vì sao?]
Không biên dịch được. Kiểu của `d` là `Discount`, và `Discount` chỉ hứa có `apply`. Lúc biên dịch máy không xét object thật là gì.
::::

::::deep[Vì sao máy không thể chọn sẵn hàm `apply` lúc biên dịch?]
Biến kiểu `Discount` có thể dẫn tới object của nhiều class, tuỳ dữ liệu lúc chạy. Tới lúc gọi mới biết đó là object nào.
::::

::::deep[Vì sao `checkout` không phải sửa khi có kiểu giảm giá mới?]
Nó chỉ dựa vào lời hứa `apply`, không nhắc tên class nào. Class mới giữ đúng lời hứa đó thì đưa vào là chạy.
::::

## Khi phỏng vấn hỏi

:::interview[Interface để làm gì?]{level=junior}
**Interface tách "cần làm gì" khỏi "làm thế nào", nên nơi gọi không phụ thuộc vào một class cụ thể.**

Ví dụ hàm tính tiền chỉ biết `Discount.apply`, còn giảm theo phần trăm hay theo số tiền là chuyện của từng class. Thêm kiểu mới thì viết class mới. Lúc chạy, Java nhìn object thật để chọn đúng hàm, đó là đa hình. Spring, bộ thư viện bạn học ở chặng Web, dùng interface như vậy ở rất nhiều chỗ.
:::
