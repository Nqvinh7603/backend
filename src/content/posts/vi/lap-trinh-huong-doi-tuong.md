---
title: "Class, object và ranh giới truy cập: giữ object luôn hợp lệ"
description: "41 hoá đơn có số lượng âm, vì 23 chỗ trong code được gán thẳng vào field quantity. Sửa class Order từng bước để biết object, constructor, private và static dùng làm gì."
date: 2026-11-17
area: oop-design
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> Cụm bài **Lập trình hướng đối tượng**: **1. Class, object, access modifier** · [2. Immutable, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
Class mô tả một loại dữ liệu kèm những việc làm được với nó, object là từng cái cụ thể tạo ra bằng `new`. Khoá field bằng `private` rồi kiểm tra trong constructor và method thì object sai không có đường ra đời. Field `static` là của chung cả class, đừng cất dữ liệu của riêng ai trong đó.
:::

::::sheet
### Class và object
Class khai báo field và method, object là một **instance** tạo từ class bằng `new`. Mỗi object có trạng thái và định danh riêng.

| Thành phần | Trong code | Ví dụ |
| --- | --- | --- |
| Trạng thái | field | tên, tuổi |
| Hành vi | method | ăn, kêu |
| Định danh | tham chiếu | hai con chó cùng tên vẫn khác |

### Constructor kiểm tra dữ liệu khi tạo object
Constructor trùng tên class, không có kiểu trả về và chạy khi bạn gọi `new`. Nó kiểm tra **invariant**, tức điều kiện luôn phải đúng, ví dụ tuổi không âm.

```java
Animal(String name) {
    this(name, 0);       // constructor chaining
}
Animal(String name, int age) {
    if (age < 0) throw new IllegalArgumentException();
    this.name = name;    // this.name là field
    this.age = age;
}
```

### Thành viên static thuộc về class
Field `static` chỉ có một bản dùng chung cho mọi instance, và method `static` không có `this`. Bạn dùng `static` khi giá trị không phụ thuộc vào từng object.

```mermaid
flowchart TD
  C["class Animal: static count = 3"]
  A1["dog1: Mực"] -.->|chung| C
  A2["dog2: Vàng"] -.->|chung| C
  A3["dog3: Đốm"] -.->|chung| C
```

### Package và import
Package nhóm các class liên quan và tạo **namespace**, nên `java.util.Date` và `java.sql.Date` không trùng tên nhau. Muốn gọi class ở package khác bằng tên ngắn thì phải `import`.

- Tên package viết thường, theo tên miền đảo ngược như `com.company.module`
- Thư mục phải khớp tên package
- `java.lang` luôn được import sẵn
- Chia theo tính năng thường dễ bảo trì hơn theo tầng

### Bốn mức truy cập từ private tới public
Hãy bắt đầu từ `private` và chỉ mở khi cần, vì đóng lại thứ đã `public` sẽ làm hỏng code đang gọi nó.

| Modifier | Ai thấy được |
| --- | --- |
| `private` | chỉ trong class |
| không ghi gì (package-private) | cùng package |
| `protected` | cùng package + lớp con |
| `public` | mọi nơi |

### Ghi nhớ
- Viết bất kỳ constructor nào là mất default constructor.
- Field `static` thay đổi được thì giống như biến toàn cục.
- Class top-level chỉ được `public` hoặc package-private.
- Constructor gọi setter chỉ an toàn khi class `final`.
### Điểm phỏng vấn
- Class khác object thế nào? → Class là mô tả, object là instance tạo bằng `new`.
- Vì sao `main` thường là `static`? → Để JVM gọi được khi chưa có object, từ Java 25 không bắt buộc nữa.
- Field `static` thay đổi được trong Spring hại gì? → Gây race condition, khó test, rò bộ nhớ.
### Lỗi thường gặp
- Tưởng method `void Animal()` là constructor.
- Nghĩ `protected` chỉ mở cho lớp con, thực ra cả package đều thấy.
- Quên constructor không tham số mà JPA, Jackson cần.
::::

Cuối tháng, kế toán hỏi vì sao có 41 hoá đơn ghi số lượng âm. Bạn mở code ra, class đơn hàng chỉ có thế này:

```java
public class Order {
    public String id;
    public int quantity;
}
```

Tìm trong dự án thì có 23 chỗ gán vào `quantity`. Một trong số đó là job nhập đơn từ file, nó gặp dòng ghi -3 và gán luôn -3. Thêm một câu `if` vào job là xong việc hôm nay. Nhưng còn 22 chỗ nữa, và tuần sau sẽ có người viết chỗ thứ 24.

## Class, object và phép so sánh ==

Trước hết là tên gọi của từng phần trong đoạn code trên. `Order` là class, nó cho biết một đơn hàng gồm những gì. `id` và `quantity` là field, chỗ chứa dữ liệu. Viết `new Order()` là tạo ra một đơn cụ thể, gọi là object (hay instance). Tạo 500 đơn thì có 500 object, mỗi cái giữ `quantity` của riêng nó.

Biến thì không chứa cả object. Nó chỉ giữ một tham chiếu (reference), hiểu nôm na là địa chỉ để tìm tới object. Vì vậy `==` giữa hai đơn chỉ hỏi hai biến có trỏ vào cùng một object không. Hai đơn tạo riêng, nội dung y hệt, `==` vẫn ra `false`. So nội dung là việc của `equals`, [phần 2](https://steelreed.com/posts/bat-bien-equals-hashcode-va-final/) nói kỹ chỗ này.

Class còn có method, là những việc object biết làm. `Order` ở trên chưa có method nào. Nó giữ số lượng nhưng ai muốn ghi gì vào đó cũng được.

## Dùng private và constructor để chặn quantity âm

Luật ở đây là số lượng luôn lớn hơn 0. Một điều lúc nào cũng phải đúng như vậy gọi là invariant. Chỗ hợp nhất để giữ nó là bên trong `Order`:

```java
public final class Order {
    private static final AtomicInteger CREATED = new AtomicInteger(); // một bản cho cả class
    private final String id;                    // mỗi object một bản, gán một lần
    private int quantity;

    public Order(String id, int quantity) {
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        this.id = id;
        this.quantity = quantity;
        CREATED.incrementAndGet();
    }
    public Order(String id) { this(id, 1); }    // đơn một món

    public void addItems(int more) {
        if (more <= 0) throw new IllegalArgumentException("more must be > 0");
        quantity += more;
    }
    public int quantity() { return quantity; }
}
// new Order("o1", -3);  // IllegalArgumentException: quantity must be > 0
```

`private` nghĩa là chỉ code nằm trong `Order` truy cập được field. Đổi `public` thành `private` xong, compiler (chương trình dịch code Java) báo `quantity has private access in Order` ở từng chỗ đang gán thẳng. Bạn có sẵn danh sách 23 chỗ phải sửa.

Phần trùng tên với class và không có kiểu trả về là constructor. Nó chạy một lần, lúc `new`. Kiểm tra ở đó thì đơn có số lượng -3 không được tạo ra, vì `throw` dừng constructor và báo lỗi ngay. `this.id` là field của object đang được tạo, còn `id` là giá trị người gọi đưa vào. Constructor thứ hai gọi sang constructor đầu bằng `this(id, 1)`, nên luật chỉ phải viết một lần.

Ai muốn thêm hàng thì gọi `addItems`, method này cũng kiểm. Mình cố ý không viết `setQuantity`, vì một setter gán thẳng giá trị nhận được mà không kiểm tra thì chẳng khác gì để field `public`.

```mermaid
flowchart LR
  N["new Order(...)"] --> C["Constructor<br/>kiểm tra invariant"]
  C --> O["Object hợp lệ"]
  O --> M["Chỉ đổi qua method<br/>có kiểm tra"]
  M --> O
```

Lúc đầu `new Order()` chạy được vì class chưa có constructor nào thì Java tự thêm một cái rỗng. Khi bạn viết constructor của mình thì Java không thêm cái rỗng đó nữa. JPA, chuẩn của Java để đọc ghi database, lại cần nó để tạo object. Nếu lưu `Order` bằng JPA, hãy thêm lại một constructor rỗng để `protected`, đồng thời bỏ `final` ở class và ở field `id`.

## Bốn mức truy cập: private, package, protected, public

Java có bốn mức truy cập, `private` là chặt nhất. Kế đó là mức mặc định khi bạn không ghi từ khoá nào (package-private), chỉ các class cùng package thấy nhau. Package là nhóm class liên quan để chung một thư mục, ví dụ `com.shop.order`. Rồi tới `protected`, dành cho class con kế thừa, và nhiều người quên rằng mọi class cùng package cũng thấy được nó. Rộng nhất là `public`, ai cũng gọi được.

Mình bắt đầu từ `private`, có người cần thật mới mở. Mở thêm lúc nào cũng được, còn đóng lại một thứ đã `public` là làm hỏng code của người đang gọi nó. Riêng class chỉ chứa dữ liệu, không có luật nào cần kiểm tra, thì viết bằng `record` cho gọn.

## Field static dùng chung cho mọi object của class

`CREATED` đếm số đơn đã tạo. Field thường thì mỗi object một bản, field `static` chỉ có một bản cho cả class, nên 500 đơn cùng cộng vào một bộ đếm. Nó dùng `AtomicInteger` vì nhiều thread (luồng chạy) có thể tạo đơn cùng lúc, và `++` trên một `int` thường sẽ đếm sót.

Hằng số `static final` có giá trị bất biến thì an toàn. Chỗ cần cẩn thận là dữ liệu `static` thay đổi được. Để giỏ hàng của khách trong một field `static` thì mọi request vào server cùng sửa một chỗ, và dữ liệu nằm đó tới khi tắt ứng dụng. Bài tập 1 là đúng ca này.

## Bài tập

### Bài 1: Tìm lỗi của cache giỏ hàng dùng HashMap static

Bạn nhờ AI làm chỗ giữ giỏ hàng, nó gửi đoạn dưới kèm câu "Bean là singleton nên thread-safe, không cần Redis". Ý nó là Spring chỉ tạo một `CartService` cho cả ứng dụng, nên nhiều thread dùng chung vẫn an toàn. Tìm chỗ sai, nghĩ ra một test chứng minh, rồi sửa.

```java
@Service
public class CartService {
    private static final Map<String, Cart> CARTS = new HashMap<>();
    public Cart cartOf(String userId) {
        return CARTS.computeIfAbsent(userId, id -> new Cart());
    }
}
```

::::deep[Lời giải Bài 1]
Chỉ có một object thì càng dễ lỗi, vì mọi request cùng lúc sửa chung một `HashMap`, mà `HashMap` không an toàn khi nhiều thread cùng ghi. Test: cho 16 thread cùng gọi `cartOf` với 10.000 mã khách rồi xem `CARTS.size()`. Chạy thử trên JDK 25, có lần nó báo 13.117 và hơn 300 lời gọi ném exception.

Còn ba chuyện nữa. Không có chỗ nào xoá giỏ, nên bộ nhớ tăng mãi tới `OutOfMemoryError`. Chạy ba máy chủ thì có ba `Map`, khách bị chuyển sang máy khác là mất giỏ. Và vì `static`, các test chạy trong cùng một JVM nhìn thấy giỏ của nhau.

Giỏ hàng là dữ liệu thật của khách, nên lưu vào Redis hoặc database. Nếu chỉ cần cache tạm trong máy thì dùng field thường với Caffeine, đặt số phần tử tối đa và thời gian hết hạn.
::::

### Bài 2: Chọn setStatus() hay pay() và ship()

Cách A: `Order` có `setStatus(Status)`, còn `OrderService` tự kiểm là đã thanh toán mới được giao. Cách B: `Order` có `pay()` và `ship()`, không có setter, gọi `ship()` khi chưa `pay()` thì ném lỗi. Bạn chọn cách nào, và khi nào cách kia hợp lý?

::::deep[Lời giải Bài 2]
Chọn B. Luật nằm một chỗ, và service, job chạy đêm hay trang quản trị đều phải đi qua nó. Với A, mỗi chỗ mới gọi `setStatus` là một chỗ có thể quên kiểm, giống 23 chỗ gán thẳng vào `quantity` ở đầu bài.

A ổn khi object chỉ chứa dữ liệu và không có luật nào. Nhưng khi đó `record` còn gọn hơn một class có setter.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| instance | /ˈɪnstəns/ | thể hiện cụ thể của một class | "Each instance has its own copy of the instance fields." |
| constructor chaining | /kənˈstrʌktər ˈtʃeɪnɪŋ/ | constructor gọi lẫn nhau qua this()/super() | "Constructor chaining keeps validation in one place." |
| invariant | /ɪnˈveriənt/ | ràng buộc luôn đúng | "The constructor enforces the invariant that the denominator is never zero." |
| access modifier | /ˈækses ˈmɑːdɪfaɪər/ | phạm vi truy cập | "I start with the most restrictive access modifier and widen it only when needed." |
| package-private | | phạm vi trong package | "Package-private classes keep implementation details out of the public API." |
| namespace | /ˈneɪmspeɪs/ | không gian tên | "Packages give each class a namespace, so two classes can share a simple name." |
| static member | /ˈstætɪk ˈmembər/ | thành viên thuộc về class | "A static member is shared by all instances and has no `this`." |
| default constructor | /dɪˈfɔːlt kənˈstrʌktər/ | constructor mặc định do compiler sinh | "Once you declare any constructor, the default constructor disappears." |
