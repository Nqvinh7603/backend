---
title: "Abstract class hay interface: chọn kiểu trừu tượng và tránh object khởi tạo dở"
description: "Vì sao phía gọi nên phụ thuộc vào hợp đồng thay vì cài đặt cụ thể; cách chọn interface, abstract class, sealed interface hay composition; thứ tự khởi tạo object và bẫy gọi method override trong constructor (kể cả cách sửa mới của Java 25); cách duyệt class hierarchy do AI viết."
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
```mermaid
flowchart LR
  Q{"Các cài đặt<br/>chia sẻ gì?"} -->|chỉ hợp đồng| I["Interface"]
  Q -->|trạng thái + khung xử lý| A["Abstract class"]
  Q -->|tập biến thể cố định| S["Sealed interface"]
  Q -->|chỉ vài hàm tiện ích| C["Composition"]
```

- Phía gọi phụ thuộc **hợp đồng** ("làm được gì") thì thay được cài đặt và mock khi test mà không sửa phía gọi.
- Interface: hợp đồng không trạng thái, một class cài nhiều cái; abstract class: lớp cha dở dang có field, constructor, chỉ kế thừa một.
- Interface có `default`, `static`, `private`; hai default trùng tên thì class phải tự override.
- Khởi tạo: static trước instance, cha trước con; constructor cha gọi method override thì lớp con thấy field còn `null`.
- Duyệt hierarchy AI viết: tìm `UnsupportedOperationException`, lời gọi override trong constructor, lớp `Base…` chỉ để gom tiện ích.

**Đọc tiếp nếu:** bạn đang tách `PaymentGateway`, `Notifier` hay repository thành nhiều cài đặt, hoặc sắp duyệt một class hierarchy do AI sinh.
:::

::::sheet
### Hai công cụ trừu tượng
**Trừu tượng** là giữ hành vi phía gọi cần, giấu chi tiết cài đặt. Cả hai đều không `new` trực tiếp được.

| | Abstract class | Interface |
| --- | --- | --- |
| Field instance, constructor | Có | Không |
| Kế thừa | `extends` một | `implements` nhiều |
| Dùng khi | Cùng họ, chia sẻ code | Khả năng chung |

### Interface hiện đại
"Interface chỉ có abstract method" chỉ đúng tới Java 7. Từ Java 8 có **`default`** và `static`, Java 9 có `private`; vẫn không có trạng thái instance.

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

### Xung đột default method
Hai interface cùng default method thì class **bắt buộc override**. Không xung đột thì method của class luôn thắng ("**class wins**").

```java
class C implements A, B {
    @Override public String hello() {
        return A.super.hello() + B.super.hello();
    }
}
```

### Sealed interface
Java 17: chỉ class trong `permits` được cài đặt, nên compiler kiểm tra **`switch` đủ trường hợp**, không cần `default`.

- `sealed interface PaymentResult permits Success, Failure`
- Kết hợp record và switch pattern matching
- Thêm trường hợp mới: switch thiếu sẽ lỗi biên dịch

### Thứ tự khởi tạo
**Static trước instance, cha trước con**, initializer trước thân constructor. Phần static chỉ chạy một lần khi nạp class.

```mermaid
flowchart TD
  A["Static Parent"] --> B["Static Child"]
  B --> C["Field + khối init Parent"]
  C --> D["Constructor Parent"]
  D --> E["Field + khối init Child"]
  E --> F["Constructor Child"]
```

### Ghi nhớ
- Backend dùng interface nhiều hơn: dễ thay cài đặt, dễ mock.
- Default method sinh ra để tiến hoá interface đã public.
- Abstract class có constructor, chạy qua `super(...)`.
- Lần `new Child()` thứ hai chỉ chạy phần instance.
### Điểm phỏng vấn
- Khi nào abstract class, khi nào interface? → Cùng họ chia sẻ trạng thái, hay hợp đồng.
- Hai interface cùng default method? → Phải override, gọi lại bằng `A.super.hello()`.
- Sealed interface giúp gì? → Sum type, compiler kiểm tra switch đủ.
### Lỗi thường gặp
- Constructor cha gọi method bị override: field con còn `null`, gây NPE.
- Để `this` lộ ra (listener, thread) ngay trong constructor.
- Nghĩ abstract class bắt buộc có ít nhất một method abstract.
::::

## 1. Vấn đề

`CheckoutService` gọi thẳng `StripeClient` ở 14 chỗ. Thêm VNPay phải sửa cả 14, và mọi test checkout gọi Stripe sandbox, CI chậm thêm 6 phút. Bản refactor đầu gom code chung vào `BasePaymentGateway`; lên staging, `VnpayGateway` ném `NullPointerException` ngay lúc khởi động.

## 2. Ý chính

Phía gọi chỉ nên biết **hợp đồng**. Có hai cách chia sẻ giữa các cài đặt: chỉ chia sẻ hợp đồng (**interface**), hoặc chia sẻ cả trạng thái và khung xử lý (**abstract class**).

| | Interface | Abstract class |
| --- | --- | --- |
| Field của instance | Không (chỉ hằng) | Có |
| Constructor | Không | Có |
| Method có thân | `default`, `static`, `private` | Tuỳ ý |
| Một class dùng được | Nhiều | Một |

### 2.1 Chọn cái nào?

Mặc định là interface. Chỉ chuyển sang lớp cha khi các cài đặt thật sự chia sẻ trạng thái và một khung cố định.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Interface | ranh giới giữa thành phần, cần mock, class không liên quan cùng một khả năng (`Comparable`) | chỉ để có chỗ nhét code chung |
| Abstract class | cùng họ, chung field và khung (**Template Method**) | lớp con phải "tắt" method của cha |
| Sealed interface | tập biến thể cố định: kết quả thanh toán, trạng thái đơn | người ngoài cần cắm thêm cài đặt |
| Composition | chỉ dùng lại vài hàm tiện ích | |

### 2.2 Object được khởi tạo theo thứ tự nào?

**Static trước instance, cha trước con.** Nhưng **dynamic dispatch** vẫn chọn bản override của con, nên constructor cha gọi method override thì bản đó đọc field con còn `null`. Đây chính là NPE ở mục 1.

## 3. Trong Java

```java
public interface PaymentGateway {                      // hợp đồng: không trạng thái
    PaymentResult charge(String orderId, BigDecimal amount);
    default boolean supportsRefund() { return false; } // tiến hoá API không vỡ class cũ
}

public abstract class HttpGateway implements PaymentGateway {
    private final ApiClient api;
    protected HttpGateway(ApiClient api) { this.api = api; }   // không gọi method override ở đây
    public final PaymentResult charge(String orderId, BigDecimal amount) {
        return parse(api.post(buildRequest(orderId, amount)));  // Template Method
    }
    protected abstract ApiRequest buildRequest(String orderId, BigDecimal amount);
    protected abstract PaymentResult parse(ApiResponse response);
}

public sealed interface PaymentResult permits Success, Failure { }
// switch (result) { case Success s -> ...; case Failure f -> ...; }  // compiler kiểm đủ nhánh
```

Ngôn ngữ khác: C# có cả `interface` (default method) và `abstract class`; Go chỉ có interface ngầm định và struct embedding.

::::deep[Hai default trùng tên, và cách sửa bẫy constructor ở Java 25]
Hai interface cùng có `default String hello()` thì compiler buộc class override; gọi lại từng bản bằng `A.super.hello()`. Không xung đột thì method của class luôn thắng default.

Bẫy constructor có ba cách sửa:

- Constructor chỉ gọi method `private`, `static`, `final`.
- Truyền giá trị đã tính sẵn qua `super(value)`, hoặc dùng factory method gọi bước phụ thuộc lớp con **sau** khi tạo xong.
- Java 25 cho viết lệnh trước `super()` (flexible constructor bodies): `Child(String n) { this.name = n; super(); }`. Chỉ gán được field **không có initializer**.

`javac -Xlint:this-escape` cảnh báo constructor gọi method có thể override trên class `public`.
::::

## 4. Làm việc với AI

**Giao cho AI:** vẽ class diagram từ code có sẵn, sinh `FakeGateway` cho test, viết một contract test chạy lại cho mọi cài đặt.

**Tự kiểm trong code AI viết:**

- [ ] Phía gọi nhận interface, không nhận class cụ thể hay lớp `Base…`.
- [ ] Không có method ném `UnsupportedOperationException` hay thân rỗng chỉ để "đủ hợp đồng".
- [ ] Constructor không gọi method có thể override; `-Xlint:this-escape` không có cảnh báo mới.
- [ ] Tập biến thể đóng thì dùng `sealed`, và `switch` không có `default` nuốt mất biến thể mới.

## 5. Bài tập

### Bài 1: Duyệt `BaseNotifier` AI viết

AI ghi trong PR: "Chỉ refactor, không đổi hành vi". Lên staging, `EmailNotifier` ném `NullPointerException` khi khởi động. Tìm lỗi, nêu test chứng minh, sửa.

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
Constructor `BaseNotifier` chạy trước khi `templateDir` được gán, nhưng dispatch vẫn gọi `EmailNotifier.loadTemplate()`. `templateDir` còn `null`, `resolve` ném NPE. Test: một unit test chỉ `new EmailNotifier()` là đỏ.

Sửa:

- Lớp con tự đọc file rồi gọi `super(template)`, hoặc factory `EmailNotifier.create(dir)`.
- Tốt hơn: bỏ lớp cha. Template là dữ liệu, truyền một `TemplateLoader` vào bằng composition.

Mô tả PR cũng sai: đổi thứ tự khởi tạo là đổi hành vi.
::::

### Bài 2: Chọn giữa hai thiết kế

Khách sạn có lễ tân và lao công; chỉ lao công được gán phòng. AI đưa hai phương án: (A) abstract class `Employee` có sẵn `assign(Room)`, `Receptionist` override bằng `throw new UnsupportedOperationException()`; (B) `Employee` cài interface `Payable`, chỉ `Housekeeper` cài thêm `RoomAssignable`. Chọn một, nêu lý do và điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **B**. Ở A, `Receptionist` nhận một hợp đồng nó không giữ được: phía gọi cầm `Employee` không biết gọi `assign` có an toàn không (vi phạm Liskov và Interface Segregation). Ở B, chỉ ai cài `RoomAssignable` mới được gán phòng; `payroll()` không cần `if` theo loại nhân viên.

Lựa chọn đổi khi mọi loại nhân viên đều phụ trách phòng: lúc đó `assign` thuộc hợp đồng chung. Nếu quy tắc lương đổi theo hợp đồng lao động thay vì theo loại, tách `SalaryPolicy` và dùng composition.
::::

## Tóm tắt

- Mặc định phía gọi phụ thuộc interface; abstract class chỉ khi cùng họ chia sẻ trạng thái và khung.
- Interface không có trạng thái; hai default trùng tên thì class override, gọi `A.super.method()`.
- Sealed + record + `switch`: compiler kiểm tra đủ trường hợp.
- Static trước instance, cha trước con; không gọi method có thể bị override trong constructor.
- Method ném `UnsupportedOperationException` là dấu hiệu hợp đồng sai.

Đọc thêm: [SOLID với ví dụ Java](/posts/solid-voi-vi-du-java).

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
