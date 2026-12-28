---
title: "Enum trong Java: tập giá trị đóng để compiler bắt lỗi thay bạn"
description: "Thêm một trạng thái đơn hàng, cuối tháng báo cáo doanh thu dư 2,3% mà log không có lỗi nào. Từ chuyện đó đi qua enum trong Java, cách viết switch để compiler nhắc bạn, và cách đọc chữ người dùng gửi lên mà không trả 500."
date: 2026-11-17
area: oop-design
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [enum, enum-constructor, constant-specific-body, enum-valueof, exhaustive-switch]
---

> Cụm bài **Enum và nested class**: **1. Enum là một class** · [2. Enum ở production](/posts/enum-trong-database-va-api) · [3. Nested class và lambda](/posts/nested-class-va-lambda)

:::summary
Enum là một kiểu chỉ có đúng những giá trị bạn liệt kê, gõ sai là không biên dịch được. `switch` trên enum của mình thì bỏ `default`, để ngày thêm giá trị mới compiler chỉ ra từng chỗ phải sửa. Chữ từ ngoài gửi vào thì đổi sang enum ở một chỗ, không khớp thì trả 400.
:::

::::sheet
### Từ hằng số đến enum
Hằng `String`/`int` để compiler nhận mọi chuỗi bất kỳ. Enum là **kiểu riêng** với tập giá trị đóng: chỉ giá trị đã khai báo mới biên dịch được.

```java
void grant(String role) { ... }
grant("SUPERADMIN");   // vẫn biên dịch được

enum Role { ADMIN, EDITOR, VIEWER }
void grant(Role role) { ... }
grant(Role.ADMIN);     // chỉ 3 giá trị (hoặc null)
// grant("ADMIN");     // lỗi biên dịch
```

### Enum là một class
Compiler biến enum thành class ngầm **`extends Enum`**, mỗi hằng là một `static final` object tạo **một lần**.

- Mỗi hằng duy nhất, nên so bằng `==` (an toàn với `null`)
- Không kế thừa class khác, nhưng implement được interface
- Constructor luôn `private`, không `new` được
- Field nên `final`: hằng là singleton dùng chung toàn JVM

### Gắn dữ liệu và hành vi
Mỗi hằng mang được field, method, thậm chí **thân riêng**. Implement interface thì mỗi hằng là một **strategy** có sẵn, không cần tạo object.

| Cách | Hợp khi | Ví dụ |
| --- | --- | --- |
| Field `final` + constructor | Hằng khác nhau ở dữ liệu | `Priority(label, sla)` |
| Method `abstract` + thân riêng | Mỗi hằng override nhiều logic | `ShippingMethod.fee()` |
| Lambda vào constructor | Chỉ khác một biểu thức | `Operation.PLUS` |

### Parse input bên ngoài
`valueOf` phân biệt hoa thường, không trim và **ném exception** chứ không trả `null`. Input người dùng thì tra qua `Map` dựng sẵn, trả **`Optional`**.

```java
static Optional<OrderStatus> parse(String raw) {
  if (raw == null) return Optional.empty();
  return Optional.ofNullable(BY_NAME.get(
      raw.strip().toUpperCase(Locale.ROOT)));
}
// BY_NAME dựng trong static {} sau các hằng
```

### Switch không `default`
Switch expression trên enum không có `default` được compiler kiểm tra **exhaustive**: thêm hằng mới là compiler báo mọi chỗ cần sửa.

```mermaid
flowchart TD
  A["Thêm Status.DELETED"] --> B{"Switch có default?"}
  B -->|không| C["Lỗi biên dịch đúng chỗ cần sửa"]
  B -->|có| D["Hằng mới lặng lẽ rơi vào default"]
  D --> E["Sai nghiệp vụ, không ai biết"]
```

### Ghi nhớ
- Enum cho tập giá trị do code quyết định, ít đổi.
- Không dùng `ordinal()` trong nghiệp vụ: sắp lại hằng là đổi.
- `default` chỉ cho enum bên ngoài, và làm nó ồn ào.
- Mỗi trường hợp mang dữ liệu khác: sealed interface + record.
### Điểm phỏng vấn
- Vì sao so enum bằng `==`? → Mỗi hằng là một object duy nhất.
- Enum kế thừa được class khác? → Không, đã ngầm `extends Enum`; chỉ implement interface.
- Parse enum từ query param an toàn? → `Map` dựng sẵn, `Locale.ROOT`, trả `Optional`.
### Lỗi thường gặp
- Constructor enum dùng static field của chính enum: lỗi hoặc `ExceptionInInitializerError`.
- `toUpperCase()` không `Locale.ROOT`: hỏng trên máy locale Thổ Nhĩ Kỳ.
- Để `valueOf` ném exception từ input người dùng thành lỗi 500.
::::

Cửa hàng bắt đầu cho hoàn tiền một phần, nên team thêm trạng thái `PARTIALLY_REFUNDED` cho đơn hàng. Code biên dịch được, test xanh, không ai phàn nàn. Cuối tháng, báo cáo doanh thu dư 2,3% so với tiền thật trong tài khoản. Log không có dòng lỗi nào.

## Bỏ default để compiler đi tìm giúp

Lần ngược từ báo cáo thì tới hàm này:

```java
static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {
        case PENDING, SHIPPED, CANCELLED -> false;
        default -> true;      // lúc viết thì chỉ còn mỗi DELIVERED
    };
}
```

`switch` xem `s` là giá trị nào rồi trả kết quả tương ứng, `default` nhận mọi thứ còn lại. Trạng thái mới rơi vào đó và được tính như đơn đã giao. Trong dự án có bốn `switch` như vậy. Viết lại, kể hết từng giá trị:

```java
static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {
        case DELIVERED -> true;
        case PENDING, SHIPPED, CANCELLED -> false;
    };
}
```

Lần này thêm `PARTIALLY_REFUNDED` thì compiler (chương trình dịch code Java) dừng lại: `the switch expression does not cover all possible input values`. Cả bốn chỗ hiện ra trước khi code lên server.

Nó biết bạn còn thiếu là nhờ `OrderStatus` là enum, một kiểu mà mọi giá trị đã được liệt kê sẵn. Nếu trạng thái là `String` thì không có danh sách nào để so. `setStatus("SHIPED")` thiếu một chữ P vẫn biên dịch được, và chỉ lộ ra khi có đơn đi lạc.

Lưu ý là Java chỉ kiểm đủ khi `switch` trả về một giá trị như ở trên. `switch` kiểu câu lệnh cũ trên enum mà thiếu nhánh thì vẫn qua.

## Mỗi giá trị là một object có sẵn

```java
public enum OrderStatus {
    PENDING("Chờ xác nhận"), SHIPPED("Đang giao"), DELIVERED("Đã giao"), CANCELLED("Đã huỷ");

    private final String label;
    OrderStatus(String label) { this.label = label; }
    public String label() { return label; }
}
```

Bên dưới, enum là một class. Bốn cái tên kia gọi là hằng, mỗi hằng là một object được Java tạo đúng một lần. Vì thế nó có field và constructor như class thường, chữ trong ngoặc chính là thứ đưa vào constructor. Không ai `new` thêm được cái thứ năm. Cả chương trình chỉ có một `SHIPPED` nên so bằng `==` là đủ, và field của hằng nên để `final`, vì sửa một chỗ là đổi ở mọi nơi.

Enum còn có `ordinal()`, số thứ tự của hằng tính từ 0. Đừng lưu số này. Chèn một hằng vào giữa là những hằng phía sau đổi số hết. Lưu enum xuống database thế nào cho an toàn thì có ở [phần 2](https://steelreed.com/posts/enum-trong-database-va-api/).

## Khi trình duyệt gửi chữ shipped

Cùng tuần đó, `GET /orders?status=shipped` trả 500. Code gọi `OrderStatus.valueOf("shipped")`, mà `valueOf` đòi khớp từng ký tự, chữ thường là nó ném `IllegalArgumentException`. Mã 500 nghĩa là server hỏng. Ở đây người gọi gửi sai, họ cần nhận 400 kèm lý do.

Enum chỉ bảo vệ được phần bên trong code. Từ trình duyệt, file CSV hay database đi vào vẫn là chữ, nên cần một chỗ đổi chữ thành enum. Mình đặt nó ngay trong `OrderStatus`, dưới các hằng:

```java
private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
static { for (OrderStatus s : values()) BY_NAME.put(s.name(), s); }

public static Optional<OrderStatus> parse(String raw) {
    if (raw == null) return Optional.empty();
    return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
}
// parse("shipped") -> Optional[SHIPPED]; parse("SHIPED") -> Optional.empty
```

`BY_NAME` là bảng tra từ tên sang hằng, khối `static` điền nó một lần lúc class được nạp. `Optional` là cái hộp có thể rỗng, người gọi thấy nó thì phải nghĩ tới trường hợp không tìm ra; ở controller, hộp rỗng thì trả 400. `Locale.ROOT` để viết hoa không phụ thuộc ngôn ngữ của máy: máy đặt tiếng Thổ Nhĩ Kỳ viết hoa chữ `i` thành `İ`, và `shipped` sẽ không khớp.

## Lúc enum không còn vừa

Danh mục sản phẩm do admin tự thêm thì để trong bảng database, vì thêm hằng là phải sửa code rồi deploy lại. Enum hợp với những giá trị mà code phải xử lý khác nhau.

Enum cũng không vừa khi mỗi trường hợp mang dữ liệu riêng. Trả bằng thẻ cần 4 số cuối, trả bằng ví cần tên ví, mà hằng thì dùng chung cho mọi khách nên không chứa được. Khi đó dùng sealed interface, tức interface ghi rõ những class nào được phép implement:

```java
sealed interface Payment permits Card, Wallet {}
record Card(String last4) implements Payment {}
record Wallet(String provider) implements Payment {}

String describe(Payment p) {
    return switch (p) {
        case Card(String last4) -> "Thẻ ****" + last4;
        case Wallet(String provider) -> "Ví " + provider;
    };
}
```

Danh sách ở đây cũng đóng nên `switch` không cần `default`. Đổi lại, lúc lưu database hay chuyển sang JSON bạn phải tự ghi kèm nó là loại nào.

## Bài tập

### Bài 1: Duyệt registry "tự đăng ký"

AI đưa đoạn này kèm lời giải thích: "Mỗi hằng tự đăng ký vào map trong constructor, khỏi lo quên cập nhật bảng tra. Biên dịch không lỗi." Chạy thì chuyện gì xảy ra, và sửa thế nào?

```java
enum Currency {
    VND("704"), USD("840");
    private static final Map<String, Currency> BY_CODE = new HashMap<>();
    private final String code;
    Currency(String code) { this.code = code; register(this); }
    private static void register(Currency c) { BY_CODE.put(c.code, c); }
}
```

::::deep[Lời giải Bài 1]
Java tạo các hằng trước, rồi mới chạy dòng tạo `BY_CODE`. Lúc `VND` gọi `register` thì map còn là `null`. Compiler có chặn constructor đụng thẳng vào `BY_CODE`, nhưng đi vòng qua một method thì nó không thấy.

Lần đầu có ai dùng tới `Currency`, bạn nhận `ExceptionInInitializerError`, bên trong là `NullPointerException`. Từ lần thứ hai chỉ còn `NoClassDefFoundError: Could not initialize class Currency`. Vì vậy khi gặp lỗi này, tìm dòng log đầu tiên sau lúc khởi động.

Sửa: bỏ `register`, điền map trong khối `static` đặt dưới các hằng như `OrderStatus`. Thêm một test chỉ gọi `Currency.values()` là đủ bắt lỗi kiểu này.
::::

### Bài 2: Đọc sự cố `MatchException`

Từ 10:20, 0,4% request `GET /payments/{id}` trả 500, log ghi `java.lang.MatchException` tại `PaymentLabels.label`. Sáng đó Dependabot vừa nâng SDK thanh toán từ 3.4 lên 3.5, bản mới có thêm hằng `PaymentStatus.ON_HOLD`. `PaymentLabels` nằm trong một file jar dùng chung, build từ tháng trước với SDK 3.4, và `switch` trong đó không có `default`. Giải thích vì sao có lỗi, rồi nêu việc bạn làm trong 15 phút đầu và cách để lần sau không gặp lại.

::::deep[Lời giải Bài 2]
Compiler chỉ kiểm đủ trường hợp vào lúc biên dịch. File jar được biên dịch khi chưa có `ON_HOLD`, tới lúc chạy gặp giá trị lạ, không nhánh nào khớp nên Java ném `MatchException`. 0,4% là phần thanh toán đang bị giữ.

Trong 15 phút đầu, đưa SDK về 3.4 và deploy lại, rồi xem còn service nào dùng cùng file jar đó.

Enum của thư viện ngoài thì người khác thêm hằng lúc nào cũng được. Vì vậy hãy đổi nó sang enum của mình ngay khi nhận về, có thêm hằng `UNKNOWN` cho giá trị lạ, gặp thì ghi log và đếm. Sau đó build lại jar dùng chung và nâng SDK cùng lúc ở mọi nơi.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| enumeration | /ɪˌnuːməˈreɪʃn/ | kiểu liệt kê | "An enumeration gives us a closed set of values checked at compile time." |
| constant-specific body | /ˈkɑːnstənt spəˈsɪfɪk/ | thân riêng của từng hằng | "Each constant has a constant-specific body that overrides the abstract method." |
| ordinal | /ˈɔːrdənl/ | số thứ tự khai báo | "I never persist the ordinal, because reordering the constants would corrupt the data." |
| exhaustive | /ɪɡˈzɔːstɪv/ | đầy đủ mọi trường hợp | "The switch expression is exhaustive, so the compiler flags every place to update." |
| sealed interface | /siːld ˈɪntərfeɪs/ | interface giới hạn implementation | "When each case carries different data, I use a sealed interface with records." |
| type safety | /taɪp ˈseɪfti/ | an toàn kiểu | "Enums give us type safety that String constants can't." |
| lookup table | /ˈlʊkʌp ˈteɪbl/ | bảng tra cứu | "I build a lookup table once in a static block instead of looping over values()." |
| state machine | /steɪt məˈʃiːn/ | máy trạng thái | "The order status enum doubles as a small state machine with allowed transitions." |
