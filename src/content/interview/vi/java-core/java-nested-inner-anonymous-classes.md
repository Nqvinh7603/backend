---
title: "Static nested class, inner class, local class và anonymous class khác nhau thế nào?"
level: junior
access: pro
order: 430
subtopic: classes-enums-records
tier: extended
tags: [nested-class, oop]
posts: [nested-class-va-lambda]
related: [lambda-this-and-effectively-final, inner-class-lambda-memory-leak, java-immutable-class-design]
quiz:
  question: "Vì sao `Builder` của `Order` được khai báo là `static class Builder` chứ không phải inner class?"
  options:
    - "Static nested chạy nhanh hơn vì JIT inline được mọi method của nó"
    - "Inner class cần sẵn một `Order` (`Outer.this`), mà Builder chạy trước"
    - "Inner class không đọc được field `private` của class bao ngoài"
    - "Chỉ static nested class mới được có constructor"
  answer: 1
  why: "Muốn tạo inner class phải có instance outer, còn Builder dùng để tạo ra chính instance đó. Inner class vẫn đọc được field `private` của outer, nên đó không phải lý do."
  wrong:
    - "JIT inline method của inner class cũng như của static nested class; tốc độ không phải lý do."
    - "Inner class đọc được mọi field `private` của class bao ngoài, và static nested class cũng vậy."
    - "Inner class cũng khai báo constructor như mọi class khác."
---

## Trả lời ngắn

**Static nested class** không dính tới object bên ngoài; **inner class** gắn với một object và **ngầm giữ `Outer.this`**; **anonymous class** là class không tên viết tại chỗ.

```mermaid
flowchart TD
  A["Cần class lồng"] -->|"callback một lần"| E["Lambda hoặc<br/>anonymous class"]
  A -->|"class có tên"| B["Cần dữ liệu của outer?"]
  B -->|"không"| C["Static nested<br/>mặc định, Builder"]
  B -->|"có"| D["Inner class<br/>giữ ngầm Outer.this"]
```

**3 ý phải nói:**

1. Mặc định chọn static nested, như `Builder`.
2. Inner class sống lâu hơn outer gây rò bộ nhớ.
3. Callback một lần nay thường viết bằng lambda.

## 1. Bốn loại trông thế nào?

Static nested như phòng trọ riêng trong toà nhà; inner class như phòng ngủ trong căn hộ, phải có căn hộ mới có phòng.

```java
class Order {
    private final List<String> lines = new ArrayList<>();
    static class Builder { }                       // không cần Order
    class LineView { int count() { return lines.size(); } } // dùng Order.this
}
new Order.Builder();             // tạo thẳng
new Order().new LineView();      // phải có Order trước
```

## 2. Dùng loại nào khi nào?

| Loại | Giữ `Outer.this` | Dùng khi |
|---|---|---|
| Static nested | Không | Builder, class phụ trợ |
| Inner | Có (từ JDK 18: chỉ khi có dùng outer) | cần đọc dữ liệu của outer |
| Anonymous | Có (trong method thường) | callback một lần |

## 3. Vì sao `Builder` là static nested?

Builder phải tạo được **trước khi** có `Order`: `new Order.Builder()...build()`. Nếu là inner class thì cần `Order` trước, vô lý.

## Câu hỏi nối tiếp

- **Anonymous class khác lambda ở đâu?** `this` trong lambda là class bao ngoài; anonymous class có `this` riêng và có thể nhiều method.
- **Rò bộ nhớ xảy ra thế nào?** Listener là inner class đăng ký vào chỗ sống lâu, kéo theo cả outer không được dọn.
- **Bẫy:** "Class lồng nào cũng giữ outer." Chỉ inner, local và anonymous trong method thường mới giữ.
