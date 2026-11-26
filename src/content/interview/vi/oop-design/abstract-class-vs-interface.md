---
title: "Abstract class và interface khác nhau thế nào? Khi nào dùng cái nào?"
level: mid
access: free
order: 70
tags: [oop, interface, abstract-class]
posts: [abstract-class-va-interface]
related: [sealed-interface-vs-enum, template-method-vs-strategy, composition-over-inheritance]
---

## Trả lời ngắn

Interface mô tả một năng lực/hợp đồng ("làm được gì"), một class implement nhiều interface, không có state instance. Abstract class là một lớp cha dở dang ("là gì"), có state, constructor, method `protected`, nhưng chỉ kế thừa được một. Mặc định chọn interface cho hợp đồng giữa các thành phần; dùng abstract class khi nhiều lớp con thật sự chia sẻ state và khung xử lý chung (như Template Method).

## Giải thích sâu

| | Interface | Abstract class |
|---|---|---|
| Kế thừa | Nhiều | Một |
| State | Chỉ hằng `static final` | Field instance bất kỳ |
| Constructor | Không | Có (gọi qua `super`) |
| Method | `abstract`, `default`, `static`, `private` (Java 9+) | Đủ loại, mọi access |
| Tiến hoá | Thêm `default` không phá implementor | Thêm method thường cũng được |

### Các câu hỏi con
- **Abstract class có constructor không?** Có, để khởi tạo state chung; chỉ gọi được qua `super(...)` từ lớp con.
- **Bắt buộc có method abstract không?** Không. Class `abstract` không có method abstract vẫn hợp lệ, dùng khi chỉ muốn cấm `new` trực tiếp (ví dụ `HttpServlet`).
- **Hai interface cùng default method?** Compile lỗi cho tới khi class override và chọn tường minh:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    @Override public String hi() { return A.super.hi(); }
}
```

Luật ưu tiên: method của class (kể cả kế thừa từ superclass) thắng default method; interface con cụ thể hơn thắng interface cha.

Trong Spring, interface là cửa để mock, tạo JDK proxy và thay implementation; abstract class hợp với lớp cơ sở như `AbstractAuditableEntity` hoặc khung xử lý có các bước cố định.

## Mẹo trả lời / Câu hỏi nối tiếp

- Có thể kết hợp: interface làm hợp đồng + abstract class `AbstractXxx` làm skeleton implementation (như `AbstractList` trong JDK).
- `default` method dành cho tiến hoá API, không phải để nhét logic nghiệp vụ hay giả đa kế thừa.
- Senior: nhắc sealed interface (Java 17) khi cần tập con đóng, và composition thường tốt hơn abstract class.
- **Hiểu lầm thường gặp:** "Từ Java 8 interface giống hệt abstract class". Interface vẫn không có state instance hay constructor.
