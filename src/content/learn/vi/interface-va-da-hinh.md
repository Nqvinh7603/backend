---
title: Interface và đa hình
goal: Thêm một cách làm mới mà không phải sửa code đang dùng nó.
minutes: 18
---

Quán giảm giá theo hai kiểu: khách quen bớt 10%, khách mới bớt thẳng 20.000 đồng. Hàm tính tiền có một câu `if` cho mỗi kiểu, nên cứ thêm kiểu cho 8/3 hay Trung thu là bạn phải mở hàm đó ra sửa. Có lần sửa kiểu Trung thu mà làm hỏng luôn kiểu khách quen.

## Khai báo interface và viết class implements

**Hàm tính tiền chỉ cần biết interface `Discount`, nên thêm kiểu giảm giá mới thì viết class mới, không phải sửa hàm đó.**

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

| Trong code | Nghĩa |
| --- | --- |
| `interface Discount` | Bản khai báo những hàm một class phải có |
| `int apply(int total);` | Hàm phải có. Kết thúc bằng `;`, không có thân, vì cách tính do từng class viết |
| `implements Discount` | Cam kết có đủ các hàm của `Discount`. Record hay class thường đều viết như vậy |
| Tham số `Discount discount` | Nhận object của class nào có `implements Discount` |

Quên viết hàm `apply` thì trình biên dịch báo lỗi:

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

Chỉ cần đọc phần cuối: `AmountOff` còn thiếu hàm `apply(int)` mà `Discount` yêu cầu. Thiếu chữ `public` cũng bị báo lỗi:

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

Hàm khai trong interface như trên mặc định là `public`, và class không được đặt mức truy cập hẹp hơn, nên phải viết `public int apply`.

`@Override` không bắt buộc nhưng nên viết. Nó báo rằng hàm này thực hiện một hàm đã khai trong interface, nên gõ sai tên hàm là thấy lỗi ngay.

## Đa hình: Java chọn hàm theo object thật lúc chạy

**Lúc chạy, Java nhìn object thật thuộc class nào rồi gọi hàm `apply` của class đó.**

Bấm từng dòng và để ý `this` mỗi lần vào `apply()` là object loại gì.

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

| Lúc | Java biết gì | Java làm gì |
| --- | --- | --- |
| Biên dịch | Biến có kiểu `Discount` | Kiểm tra `Discount` có khai hàm `apply` không |
| Chạy | Object thật, vì object nào cũng ghi nó thuộc class nào | Gọi `apply` của đúng class ấy |

Java không chọn được từ lúc biên dịch, vì cùng một dòng code mà vòng lặp đầu gặp `PercentOff`, vòng sau gặp `AmountOff`.

Cách chọn hàm lúc chạy này tên là dynamic dispatch. Còn việc cùng một lời gọi mà mỗi loại object thực hiện theo cách riêng gọi là đa hình (polymorphism).

## Khi nào nên tạo interface

**Có kiểu thứ hai thì hãy tạo interface, lúc mới có một kiểu thì một class là đủ.**

Tạo sớm thì người đọc phải mở hai file để hiểu một việc. Khi có kiểu thứ hai, bạn cũng biết rõ hai kiểu có chung những hàm nào.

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
