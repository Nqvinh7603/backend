---
title: Interface và đa hình
goal: Thêm một cách làm mới mà không phải sửa code đang dùng nó.
minutes: 18
---

Quán giảm giá theo hai kiểu: khách quen bớt 10%, khách mới bớt thẳng 20.000 đồng. Hàm tính tiền có một câu `if` cho mỗi kiểu, chạy tốt. Rồi tới 8/3 thêm một kiểu, Trung thu thêm kiểu nữa, và lần nào bạn cũng phải mở hàm tính tiền ra sửa. Có lần sửa kiểu Trung thu mà làm hỏng luôn kiểu khách quen.

Hàm tính tiền không cần biết khách được giảm theo kiểu nào. Nó chỉ cần đưa tổng tiền vào và nhận lại số tiền phải trả.

## Khai báo interface và viết class implements

Trong Java, `interface` là bản khai báo những hàm mà một class phải có. Ở đây interface tên là `Discount` (giảm giá), và mỗi kiểu giảm giá là một record thực hiện interface đó:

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

`Discount` chỉ khai một hàm: kiểu giảm giá nào cũng phải có hàm `apply`, nhận tổng tiền và trả về một số `int`. Dòng đó kết thúc bằng dấu `;` và không có thân hàm, vì interface chỉ quy định phải có hàm gì, còn cách tính do từng class viết.

`PercentOff` và `AmountOff` ghi `implements Discount`, nghĩa là cam kết có đủ các hàm của `Discount`, rồi mỗi bên viết `apply` theo cách tính của mình. Ở đây dùng record, class thường cũng viết y như vậy. Còn `checkout` nhận tham số kiểu `Discount`, nên truyền vào object của class nào có `implements Discount` cũng được. Tới Trung thu, bạn viết thêm một class mới và không phải sửa `checkout`.

Nếu ghi `implements Discount` mà quên viết hàm `apply` thì trình biên dịch báo lỗi:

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

Chỉ cần đọc phần cuối của câu này: `AmountOff` còn thiếu hàm `apply(int)` mà `Discount` yêu cầu.

Viết hàm rồi nhưng thiếu chữ `public` thì cũng bị báo lỗi:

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

Hàm khai trong interface như trên mặc định là `public`, dù bạn không ghi ra. Class thực hiện interface không được đặt mức truy cập hẹp hơn, nên phải viết `public int apply`. Dòng `@Override` phía trên hàm không bắt buộc nhưng nên viết. Nó báo cho trình biên dịch rằng hàm này thực hiện một hàm đã khai trong interface, nên nếu gõ sai tên hàm, bạn thấy lỗi ngay.

## Đa hình: Java chọn hàm theo object thật lúc chạy

Trong `checkout` có đúng một dòng `discount.apply(total)`, mà chương trình có tới hai hàm `apply`. Đoạn sau cho thấy Java chọn hàm nào. Bấm từng dòng và để ý `this` mỗi lần vào `apply()` là object loại gì.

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

Lúc biên dịch, Java chỉ biết biến có kiểu `Discount`. Trình biên dịch kiểm tra `Discount` có khai hàm `apply` không, có thì chấp nhận. Tới lúc chạy, Java mới xét object thật. Object nào trong bộ nhớ cũng ghi nó thuộc class nào, và Java dựa vào đó để gọi `apply` của đúng class ấy.

Java không chọn được từ lúc biên dịch, vì cùng một dòng code mà vòng lặp đầu gặp `PercentOff`, vòng sau gặp `AmountOff`. Trong app thật, object nào được dùng còn tuỳ mã giảm giá khách nhập. Cách chọn hàm lúc chạy này tên là dynamic dispatch. Còn việc cùng một lời gọi hàm mà mỗi loại object thực hiện theo cách riêng thì gọi là đa hình (polymorphism).

## Khi nào nên tạo interface

Không cần tạo interface cho mọi class. Khi quán mới có một kiểu giảm giá thì một class là đủ. Thêm interface lúc này chỉ làm người đọc phải mở hai file để hiểu một việc. Khi có kiểu thứ hai thì hãy tạo interface, lúc đó bạn cũng biết rõ hai kiểu có chung những hàm nào.

## Tự làm

Thêm kiểu giảm giá hay gặp trên các app: giảm theo phần trăm nhưng có mức tối đa. Phần code áp dụng giảm giá đã chạy đúng, bạn không phải sửa nó.

## Tự kiểm tra

::::deep[`Discount d = new PercentOff(10);` rồi gọi `d.percent()` thì sao, và vì sao?]
Không biên dịch được. Kiểu của `d` là `Discount`, và `Discount` chỉ khai hàm `apply`. Lúc biên dịch, Java không xét object thật là gì.
::::

::::deep[Vì sao máy không thể chọn sẵn hàm `apply` lúc biên dịch?]
Biến kiểu `Discount` có thể dẫn tới object của nhiều class, tuỳ dữ liệu lúc chạy. Tới lúc gọi mới biết đó là object nào.
::::

::::deep[Vì sao `checkout` không phải sửa khi có kiểu giảm giá mới?]
Nó chỉ gọi hàm `apply` khai trong `Discount`, không nhắc tên class nào. Class mới có `implements Discount` thì truyền vào là chạy được.
::::

## Khi phỏng vấn hỏi

:::interview[Interface để làm gì?]{level=junior}
**Interface tách "cần làm gì" khỏi "làm thế nào", nên nơi gọi không phụ thuộc vào một class cụ thể.**

Ví dụ hàm tính tiền chỉ biết `Discount.apply`, còn giảm theo phần trăm hay theo số tiền thì do từng class viết. Thêm kiểu mới thì viết class mới. Lúc chạy, Java dựa vào object thật để chọn đúng hàm, đó là đa hình. Spring, bộ thư viện bạn học ở chặng Web, dùng interface như vậy ở rất nhiều chỗ.
:::
