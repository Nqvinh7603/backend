---
title: "Abstract class hay interface: chọn kiểu trừu tượng và tránh object khởi tạo dở"
description: "CheckoutService gọi thẳng StripeClient ở 14 chỗ, rồi phải thêm VNPay. Đi qua lần tách đó để thấy khi nào interface là đủ, khi nào mới cần abstract class, và vì sao lớp cha gọi method của lớp con trong constructor thì hỏng."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [abstract-class, interface, default-method, sealed-interface, initialization-order]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · **4. Abstract class, interface** · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
Bên gọi chỉ nên biết một interface, nhờ đó thay được cài đặt và viết test mà không phải sửa nó. Abstract class để dành cho lúc các cài đặt thật sự chung dữ liệu và chung các bước làm. Nếu chỉ muốn dùng lại vài hàm thì truyền một object vào là đủ. Trong constructor của lớp cha, đừng gọi method mà lớp con có thể ghi đè.
:::

::::sheet
### So sánh abstract class và interface
Cả hai đều giấu chi tiết cài đặt và không `new` trực tiếp được.

| | Abstract class | Interface |
| --- | --- | --- |
| Field instance, constructor | Có | Không |
| Kế thừa | `extends` một | `implements` nhiều |
| Dùng khi | Lớp con chung dữ liệu | Chỉ cần một hợp đồng |

### Method default, static, private trong interface
Java 8 thêm `default` và `static`, Java 9 thêm `private`. Interface vẫn không có field riêng cho từng object.

```java
interface Notifier {
    int MAX_RETRY = 3;  // public static final
    void send(String to, String msg);
    default void sendAll(List<String> to,
                         String msg) {
        to.forEach(t -> send(t, msg));
    }
}
```

### Hai interface trùng default method
Class cài cả hai interface thì phải tự override method bị trùng. Nếu lớp cha đã có sẵn method đó thì Java dùng bản của lớp cha.

```java
class C implements A, B {
    @Override public String hello() {
        return A.super.hello() + B.super.hello();
    }
}
```

### Sealed interface và switch đủ nhánh
**Sealed interface** (Java 17) chỉ cho các class trong `permits` cài đặt. Nhờ vậy compiler biết `switch` đã đủ nhánh hay chưa.

- `sealed interface PaymentResult permits Success, Failure`
- Thường dùng cùng record và pattern matching
- Thêm loại mới thì `switch` nào thiếu nhánh sẽ lỗi biên dịch

### Thứ tự khởi tạo của lớp cha và lớp con
Java chạy phần static trước, rồi dựng xong phần của lớp cha mới tới lớp con. Phần static chỉ chạy một lần, khi class được dùng lần đầu.

```mermaid
flowchart TD
  A["Static Parent"] --> B["Static Child"]
  B --> C["Field + khối init Parent"]
  C --> D["Constructor Parent"]
  D --> E["Field + khối init Child"]
  E --> F["Constructor Child"]
```

### Ghi nhớ
- Bên gọi chỉ biết interface thì dễ thay cài đặt và dễ viết test.
- `default` giúp thêm method mà không làm hỏng class cũ.
- Constructor của abstract class chạy qua `super(...)`.
- Lần `new Child()` thứ hai không chạy lại phần static.
### Điểm phỏng vấn
- Khi nào dùng abstract class? → Khi các lớp con chung field và các bước.
- Hai interface trùng default method thì sao? → Class phải override, gọi bản gốc bằng `A.super.hello()`.
- Sealed interface giúp gì? → Compiler báo lỗi khi `switch` thiếu nhánh.
### Lỗi thường gặp
- Constructor lớp cha gọi method bị override lúc field lớp con còn `null`, gây NPE.
- Đưa `this` cho listener hoặc thread khác ngay trong constructor.
- Nghĩ abstract class bắt buộc có ít nhất một method abstract.
::::

`CheckoutService` gọi thẳng `StripeClient` ở 14 chỗ. Lúc chỉ có Stripe thì không ai phiền. Rồi công ty ký với VNPay, và thêm một cổng thanh toán nghĩa là mở lại cả 14 chỗ đó để chèn `if`. Test của checkout cũng gọi sandbox của Stripe thật, mỗi lần chạy CI chậm thêm 6 phút.

## Tách StripeClient ra sau interface PaymentGateway

Đọc lại 14 chỗ kia sẽ thấy checkout chỉ cần đúng một việc: trừ tiền cho đơn này, rồi cho biết kết quả. Nó không cần biết Stripe hay VNPay, gọi HTTP hay gRPC. Ghi đúng nhu cầu đó ra thành một interface:

```java
public interface PaymentGateway {                      // hợp đồng: không trạng thái
    PaymentResult charge(String orderId, BigDecimal amount);
    default boolean supportsRefund() { return false; } // tiến hoá API không vỡ class cũ
}

public sealed interface PaymentResult permits Success, Failure { }
// switch (result) { case Success s -> ...; case Failure f -> ...; }  // compiler kiểm đủ nhánh
```

`CheckoutService` nhận một `PaymentGateway` qua constructor. Chạy thật thì đưa `StripeGateway`, test thì đưa một bản giả viết vài dòng, và 6 phút kia biến mất. Thêm VNPay là thêm một class, checkout không phải sửa.

Trong đoạn code có hai thứ đáng để ý. `supportsRefund` có sẵn thân hàm nhờ `default`, nên thêm nó vào một interface đang có nhiều class cài đặt mà không class nào vỡ. Còn `PaymentResult` là `sealed`, tức chỉ có đúng hai loại kết quả. Sau này thêm loại thứ ba, `switch` nào chưa xử lý là không biên dịch được. Muốn giữ được cái lợi đó thì đừng viết nhánh `default` trong `switch`. `sealed` hợp với những thứ có số loại cố định như kết quả hay trạng thái. `PaymentGateway` thì không nên `sealed`, vì sau này còn thêm cổng khác.

## Constructor lớp cha gọi method bị ghi đè gây NullPointerException

Viết tới class thứ hai thì thấy hai cổng giống nhau khá nhiều: cùng tạo request, gọi HTTP, đọc response. Gom phần chung lên một lớp cha `BasePaymentGateway` nghe rất hợp lý. Bản đó lên staging, `VnpayGateway` ném `NullPointerException` ngay lúc khởi động, ở một field `private final` được gán giá trị đàng hoàng.

Lý do nằm ở thứ tự dựng object. Java chạy constructor của lớp cha trước, xong mới gán các field của lớp con. Constructor lớp cha ở đây lại gọi một method mà `VnpayGateway` ghi đè. Java vẫn chọn bản của lớp con như mọi khi, nên bản đó chạy trong lúc field của nó còn là `null`.

Cách tránh đơn giản nhất là constructor chỉ nhận giá trị rồi gán. Lớp con cần tính gì thì tính trước, đưa lên bằng `super(value)`. Từ Java 25, lớp con còn được gán field của mình trước khi gọi `super()`:

```java
VnpayGateway(Path keyDir) {
    this.keyDir = keyDir;   // Java 25: được đứng trước super()
    super();
}
```

Cách này cứu được code cũ khi bạn không sửa được lớp cha. Còn ở lớp cha của mình thì sửa tận gốc vẫn hơn. Bật `-Xlint:this-escape` khi biên dịch, `javac` sẽ cảnh báo constructor nào của class `public` gọi method có thể bị ghi đè.

## Khi nào nên dùng abstract class

Abstract class làm được hai việc mà interface không làm được: có field riêng cho từng object, và có constructor. Đổi lại, một class chỉ có một lớp cha, trong khi cài bao nhiêu interface cũng được.

Các cổng ở đây cùng giữ một `ApiClient` và cùng đi qua đúng ba bước, nên lớp cha là hợp lý. Viết lại cho đúng thì nó như thế này:

```java
public abstract class HttpGateway implements PaymentGateway {
    private final ApiClient api;
    protected HttpGateway(ApiClient api) { this.api = api; }   // không gọi method override ở đây
    public final PaymentResult charge(String orderId, BigDecimal amount) {
        return parse(api.post(buildRequest(orderId, amount)));  // Template Method
    }
    protected abstract ApiRequest buildRequest(String orderId, BigDecimal amount);
    protected abstract PaymentResult parse(ApiResponse response);
}
```

`charge` là `final` nên không lớp con nào đổi được trình tự, chúng chỉ viết `buildRequest` và `parse`. Cách viết này có tên là Template Method. Checkout vẫn chỉ biết `PaymentGateway`. Mai này có cổng gọi bằng SDK riêng, nó cài thẳng interface và không đụng tới lớp cha.

Nếu thứ dùng chung chỉ là vài hàm như ký request hay định dạng số tiền, mình không dựng lớp cha. Cho chúng vào một class `RequestSigner` rồi truyền vào constructor, dễ test hơn và không ai bị buộc vào cây kế thừa. Cũng nên dừng lại khi thấy lớp con phải ghi đè một method chỉ để ném `UnsupportedOperationException`. Lúc đó lớp cha khai báo một việc mà lớp con không làm được. [SOLID với ví dụ Java](https://steelreed.com/posts/solid-voi-vi-du-java/) nói kỹ hơn về chỗ này.

## Bài tập

### Bài 1: Tìm lỗi khởi tạo trong `BaseNotifier`

AI refactor phần gửi thông báo thành abstract class. Mô tả PR ghi "chỉ refactor, không đổi hành vi". Lên staging thì `EmailNotifier` ném `NullPointerException` lúc khởi động. Tìm lỗi, nói xem test nào bắt được nó, rồi sửa.

```java
abstract class BaseNotifier {
    private final String template;
    protected BaseNotifier() { this.template = loadTemplate(); }
    protected abstract String loadTemplate();
}

class EmailNotifier extends BaseNotifier {
    private final Path templateDir = Path.of("/etc/notify");
    @Override protected String loadTemplate() {
        try { return Files.readString(templateDir.resolve("email.txt")); }
        catch (IOException e) { throw new UncheckedIOException(e); }
    }
}
```

::::deep[Lời giải Bài 1]
Constructor của `BaseNotifier` gọi `loadTemplate()` trước khi `templateDir` được gán. JVM báo đúng chỗ: `Cannot invoke "java.nio.file.Path.resolve(String)" because "this.templateDir" is null`. Một test chỉ có `new EmailNotifier()` là đủ bắt được lỗi này.

Sửa ít nhất có thể: viết một factory `EmailNotifier.create(dir)` đọc file trước, rồi đưa nội dung lên bằng `super(template)`. Tốt hơn là bỏ luôn lớp cha. Template chỉ là dữ liệu, truyền một `TemplateLoader` vào là xong.

Câu "không đổi hành vi" trong PR cũng sai. Chuyển việc đọc file vào constructor lớp cha là đổi thứ tự khởi tạo.
::::

### Bài 2: Chọn abstract class hay interface cho nhân viên khách sạn

Khách sạn có lễ tân và lao công, chỉ lao công được gán phòng để dọn. AI đưa hai phương án. (A) Abstract class `Employee` có sẵn `assign(Room)`, `Receptionist` ghi đè bằng `throw new UnsupportedOperationException()`. (B) `Employee` cài interface `Payable`, chỉ `Housekeeper` cài thêm `RoomAssignable`. Bạn chọn cái nào, và điều gì sẽ làm bạn đổi ý?

::::deep[Lời giải Bài 2]
Chọn B. Ở A, ai cầm một `Employee` cũng gọi được `assign`, và chỉ biết là không được khi chương trình đã ném lỗi. Ở B, hàm gán phòng nhận `RoomAssignable`, đưa nhầm lễ tân vào là không biên dịch được. Hàm tính lương thì chỉ cần `Payable`, không phải hỏi đây là loại nhân viên nào.

Đổi ý khi mọi nhân viên đều phụ trách phòng, lúc đó `assign` là việc chung thật. Còn nếu cách tính lương đi theo loại hợp đồng lao động thì tách nó thành một `SalaryPolicy` rồi truyền vào, đừng thêm nhánh cho cây kế thừa.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| abstraction | /æbˈstrækʃn/ | trừu tượng | "The service depends on an abstraction, not a concrete client." |
| sealed type | /siːld/ | kiểu bị giới hạn lớp con | "Sealed types make switch expressions exhaustive." |
| initialization order | /ɪˌnɪʃələˈzeɪʃn/ | thứ tự khởi tạo | "Static initializers run first, then the parent's constructor, then the child's." |
| abstract method | /ˈæbstrækt ˈmeθəd/ | method chưa có thân | "Every concrete subclass must implement the abstract method." |
| default method | /dɪˈfɔːlt ˈmeθəd/ | method có thân trong interface | "Default methods let us evolve an interface without breaking implementations." |
| template method | /ˈtemplət ˈmeθəd/ | khung thuật toán cố định ở lớp cha | "The base class defines a final template method and leaves one step abstract." |
| diamond problem | /ˈdaɪəmənd ˈprɑːbləm/ | xung đột khi kế thừa từ hai nhánh | "Java avoids the diamond problem for state by allowing only single class inheritance." |
| instance initializer | /ˈɪnstəns ɪˈnɪʃəlaɪzər/ | khối khởi tạo instance `{ }` | "Instance initializers run after the parent constructor and before the constructor body." |
