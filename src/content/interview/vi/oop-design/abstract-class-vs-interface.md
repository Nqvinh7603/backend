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

Interface nói class làm được gì. Abstract class là lớp cha chưa hoàn chỉnh, có field và constructor dùng chung. Chưa rõ thì chọn interface.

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

## 1. Abstract class giữ `id` và `createdAt` chung cho các entity

`Order`, `User`, `Invoice` đều khai lại hai field này. Gom chúng vào `AbstractAuditableEntity` rồi cho ba class kế thừa thì chỉ còn một chỗ phải sửa. Interface không làm được việc đó: field khai trong interface luôn là `static final`, nên `createdAt` sẽ thành một hằng số chung thay vì mỗi đơn một giá trị.

Abstract class còn có constructor để lớp con gọi qua `super(...)`. Đổi lại, lớp con không extends được class nào khác nữa.

## 2. Hai interface trùng default method thì không compile

Java không chọn theo thứ tự sau chữ `implements`. Compiler báo lỗi cho tới khi class tự override và nói rõ muốn dùng bản nào:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    public String hi() { return A.super.hi(); }  // "A"
}
```

## 3. Tầng service khai interface trước, thêm abstract class sau

Code đặt hàng gọi `PaymentGateway` là một interface. Trong test, bạn thay nó bằng bản giả vài dòng; sau này thêm nhà cung cấp thứ hai cũng không phải sửa code đặt hàng.

Khi các implementation bắt đầu lặp code của nhau, hãy thêm một abstract class ở giữa. JDK cũng tổ chức như vậy: `List` là interface, `AbstractList` viết sẵn phần chung cho ai muốn tự làm một list riêng.

## Câu hỏi nối tiếp

- **Abstract class bắt buộc có method abstract không?** Không. Có khi người ta đánh dấu `abstract` chỉ để cấm `new` trực tiếp.
- **`default` method để làm gì?** Thêm method vào interface cũ mà các class đang implement nó vẫn compile được.
- **Bẫy:** Từ Java 8 interface có thân method nên nhiều người bảo nó giống hệt abstract class. Nó vẫn không giữ được state của từng object và không có constructor.
