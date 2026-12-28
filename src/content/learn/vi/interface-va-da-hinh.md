---
title: Interface và đa hình
goal: Thêm một cách làm mới mà không phải sửa code đang dùng nó.
minutes: 18
---

Quán có hai kiểu giảm giá: khách quen giảm 10%, khách mới bớt 20.000 đồng. Bạn viết `if` cho từng kiểu ngay trong hàm tính tiền. Mỗi dịp lễ lại thêm một kiểu, và lần nào bạn cũng phải mở hàm tính tiền ra sửa, trong khi nó đang chạy đúng.

## Nói dễ hiểu

**Interface** là một bản cam kết: nó liệt kê các hàm mà một class hứa sẽ có, không nói hàm đó làm bên trong ra sao.

Nó giống ổ cắm điện trên tường. Quạt, nồi cơm hay sạc điện thoại, phích cắm vừa là dùng được. Ổ cắm không cần biết đó là máy gì, và mua máy mới không phải đục tường.

**Đa hình** (polymorphism) là kết quả của việc đó: cùng một lời gọi, mỗi object làm theo cách của nó.

## Viết thử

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

- `int apply(int total);` trong interface kết thúc bằng dấu chấm phẩy, không có thân hàm. Đó là lời hứa.
- `implements Discount`: record này nhận lời hứa, nên phải viết hàm `apply`. Class thường cũng `implements` được y như vậy.
- `@Override` ghi rõ "hàm này là để thực hiện lời hứa". Gõ sai tên hàm thì máy báo ngay.
- `Discount discount` trong `checkout`: nhận object của bất kỳ class nào đã `implements Discount`.

Tết này giảm kiểu khác thì bạn viết thêm một class mới. Hàm `checkout` không đổi chữ nào.

## Bên trong máy

Trong `checkout` chỉ có một dòng `discount.apply(total)`, mà có tới hai hàm `apply`. Máy chọn hàm nào, và chọn lúc nào? Bấm từng dòng, để ý `this` trong `apply()` và loại của object đó.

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

Có hai việc xảy ra ở hai thời điểm:

1. **Lúc biên dịch**, máy chỉ nhìn kiểu của biến là `Discount`. Nó kiểm tra kiểu này có hứa hàm `apply` hay không.
2. **Lúc chạy**, máy nhìn object thật. Mỗi object trong bộ nhớ đều ghi nó thuộc class nào. Máy theo đó tìm tới `apply` của đúng class ấy.

Cách chọn hàm theo object thật lúc chạy gọi là **dynamic dispatch**. Nó phải chờ tới lúc chạy vì cùng một dòng code ở trên, vòng đầu gặp `PercentOff`, vòng sau gặp `AmountOff`. Trong chương trình thật, loại giảm giá còn tuỳ khách nhập mã gì.

## Chỗ hay sai

**Hứa mà không làm.** Khai `implements` nhưng thiếu hàm:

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

Đọc phần cuối: còn thiếu `apply(int)` mà `Discount` yêu cầu.

**Quên chữ `public`.**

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

Hàm khai trong interface mặc định là `public`, dù bạn không ghi. Bên làm theo không được giấu bớt đi, nên phải viết `public int apply`.

**Tạo interface cho mọi thứ.** Mới có một cách làm thì một class là đủ. Khi có cách thứ hai, bạn tách interface ra lúc đó.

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
