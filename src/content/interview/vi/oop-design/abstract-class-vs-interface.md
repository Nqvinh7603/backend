---
title: "Abstract class và interface khác nhau thế nào? Khi nào dùng cái nào?"
level: junior
access: free
order: 160
subtopic: oop-basics
tags: [oop, interface, abstract-class]
posts: [abstract-class-va-interface]
related: [sealed-interface-vs-enum, template-method-vs-strategy, composition-over-inheritance]
quiz:
  question: "Class `C implements A, B`; cả `A` và `B` đều có `default void hi()`. Chuyện gì xảy ra?"
  options:
    - "Lỗi compile cho tới khi `C` override `hi()`, có thể chọn bằng `A.super.hi()`"
    - "Chạy được: Java lấy `hi()` của interface khai báo trước trong `implements`"
    - "Chạy được: Java lấy `hi()` của interface khai báo sau, ghi đè cái trước"
    - "Compile được, nhưng gọi `c.hi()` lỗi lúc chạy vì JVM không biết chọn cái nào"
  answer: 0
  why: "Hai default method trùng nhau là xung đột lúc compile: `C` phải override và tự chọn bằng `A.super.hi()`. Java không chọn theo thứ tự khai báo trong `implements`."
---

## Trả lời ngắn

**Interface** là **hợp đồng** ("làm được gì"), một class implement được nhiều cái; **abstract class** là **lớp cha dở dang** ("là gì"), có state và constructor nhưng chỉ kế thừa được một. Mặc định chọn **interface**.

```mermaid
flowchart TD
  Q["Lớp con cần chung<br/>state, constructor?"] -->|"Không"| I["Interface"]
  Q -->|"Có"| A["Abstract class"]
  I --> M["implement nhiều cái"]
  A --> S["chỉ extends một"]
```

**3 ý phải nói:**

1. **Interface**: hợp đồng, implement nhiều cái, **không có state instance** hay constructor, kể cả khi có `default` method.
2. **Abstract class**: có state, constructor, `protected`; chỉ **extends một**; dùng khi lớp con chia sẻ **state và khung xử lý** (Template Method).
3. Hai interface trùng **default method** thì class phải override và chọn bằng **`A.super.hi()`**.

## 1. Hai thứ khác nhau ở đâu?

| Tiêu chí | Interface | Abstract class |
|---|---|---|
| Kế thừa | nhiều | một |
| State | chỉ hằng `static final` | field instance bất kỳ |
| Constructor | không | có (gọi qua `super`) |
| Method | `abstract`, `default`, `static`, `private` (Java 9+) | đủ loại, mọi access |
| Tiến hoá API | thêm `default` không phá implementor | thêm method thường cũng được |

## 2. Abstract class có constructor không? Bắt buộc có method abstract không?

- **Constructor**: có, để khởi tạo state chung; chỉ gọi được qua `super(...)` từ lớp con.
- **Method abstract**: không bắt buộc. Class `abstract` không có method abstract vẫn hợp lệ, dùng khi chỉ muốn **cấm `new` trực tiếp** (ví dụ `HttpServlet`).

## 3. Hai interface cùng default method thì sao?

Compile lỗi cho tới khi class override và chọn tường minh:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    @Override public String hi() { return A.super.hi(); }
}
```

Luật ưu tiên:
- **Method của class** (kể cả kế thừa từ superclass) thắng default method.
- **Interface con cụ thể hơn** thắng interface cha.

## 4. Trong Spring dùng thế nào?

- **Interface**: cửa để mock, tạo JDK proxy, thay implementation.
- **Abstract class**: lớp cơ sở như `AbstractAuditableEntity` (`@MappedSuperclass` chứa `id`, `createdAt`, `updatedAt` cho mọi entity), hoặc khung xử lý có các bước cố định.
- **Kết hợp**: interface làm hợp đồng + `AbstractXxx` làm skeleton implementation (như `AbstractList` trong JDK).

## Câu hỏi nối tiếp

- **`default` method dùng để làm gì?** Tiến hoá API, không để nhét logic nghiệp vụ hay giả đa kế thừa.
- **Có lựa chọn nào khác?** Sealed interface (Java 17) khi cần tập con đóng; composition thường tốt hơn abstract class.
- **Field và method trong interface mặc định là gì?** Field luôn `public static final` (hằng số), method không thân mặc định `public abstract`; viết thêm từ khoá là thừa.
- **Bẫy:** "Từ Java 8 interface giống hệt abstract class." Interface vẫn không có state instance hay constructor.
