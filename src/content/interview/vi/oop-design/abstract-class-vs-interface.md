---
title: "Abstract class và interface khác nhau thế nào? Khi nào dùng cái nào?"
level: junior
access: pro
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
    - "Chạy được: Java lấy `hi()` của interface khai báo sau, override cái trước"
    - "Compile được, nhưng gọi `c.hi()` lỗi lúc chạy vì JVM không biết chọn cái nào"
  answer: 0
  why: "Hai default method trùng nhau là xung đột lúc compile: `C` phải override và tự chọn bằng `A.super.hi()`. Java không chọn theo thứ tự khai báo trong `implements`."
  wrong:
    - "Thứ tự trong `implements` không quyết định gì; compiler thấy hai default trùng nhau là báo lỗi."
    - "Interface sau không override interface trước: `A` và `B` ngang hàng nên compiler từ chối."
    - "Xung đột bị bắt ngay lúc compile, nên code này không bao giờ tới được lúc chạy."
---

## Trả lời ngắn

**Interface** là **hợp đồng**, implement được nhiều cái. **Abstract class** là **lớp cha làm dở**, có state và constructor nhưng chỉ kế thừa được một. Mặc định chọn **interface**.

```mermaid
flowchart TD
  Q["Lớp con cần chung<br/>state, constructor?"] -->|"Không"| I["Interface"]
  Q -->|"Có"| A["Abstract class"]
  I --> M["implement nhiều cái"]
  A --> S["chỉ extends một"]
```

**3 ý phải nói:**

1. Interface: implement nhiều cái, không có state instance.
2. Abstract class: có state, constructor, chỉ extends một.
3. Trùng default method thì override, chọn bằng `A.super.hi()`.

## 1. Hai thứ khác nhau ở đâu?

Giống bằng lái và họ hàng: một người có **nhiều bằng** (interface) nhưng chỉ có **một bố** (abstract class).

| Tiêu chí | Interface | Abstract class |
|---|---|---|
| Kế thừa | nhiều | một |
| State | chỉ hằng `static final` | field bất kỳ |
| Constructor | không | có, gọi qua `super(...)` |

## 2. Hai interface cùng default method thì sao?

Lỗi compile cho tới khi class tự override và chọn:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    public String hi() { return A.super.hi(); }  // "A"
}
```

## 3. Trong Spring dùng thế nào?

- **Interface**: để mock trong test, tạo proxy, thay implementation.
- **Abstract class**: lớp cơ sở chung như `AbstractAuditableEntity` chứa `id`, `createdAt`.
- **Kết hợp**: interface làm hợp đồng, `AbstractXxx` làm phần dùng chung (như `AbstractList`).

## Câu hỏi nối tiếp

- **Abstract class bắt buộc có method abstract không?** Không; có thể chỉ để cấm `new` trực tiếp.
- **`default` method để làm gì?** Thêm method vào interface cũ mà không phá các class đang implement.
- **Bẫy:** "Từ Java 8 interface giống hệt abstract class." Interface vẫn không có state instance hay constructor.
