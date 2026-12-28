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

Static nested class không gắn với object bên ngoài. Inner class giữ ngầm `Outer.this`. Local class nằm trong method, anonymous class thì không có tên.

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

## 1. `new Order.Builder()` chạy được khi chưa có `Order`

Builder dùng để tạo ra `Order`, nên nó phải có trước. Khai báo `static` thì gọi thẳng được. Bỏ chữ `static` đi, `Builder` thành inner class và compiler đòi một `Order` có sẵn, trong khi `Order` là thứ đang cần tạo.

```java
class Order {
    private final List<String> lines = new ArrayList<>();
    static class Builder { }                       // không cần Order
    class LineView { int count() { return lines.size(); } } // dùng Order.this
}
new Order.Builder();             // tạo thẳng
new Order().new LineView();      // phải có Order trước
```

`LineView` đọc `lines` của đúng một đơn hàng nên làm inner class là hợp lý. Cả hai loại đều đọc được field `private` của `Order`.

## 2. Inner class giữ `Outer.this` nên outer không được GC dọn

Một listener viết bằng inner class được đăng ký vào event bus sống suốt đời ứng dụng. Bus giữ listener, listener giữ `Outer.this`, nên cả object outer nằm lại trong heap dù không ai dùng nữa.

Từ JDK 18, `javac` bỏ tham chiếu ngầm này nếu class không dùng gì của outer. Dù vậy vẫn nên ghi `static` cho rõ.

## 3. Local và anonymous class khai báo ngay trong method

Local class có tên nhưng chỉ dùng được trong method chứa nó, ít gặp. Anonymous class viết liền sau `new`, dùng một lần. Callback có một method thì chọn lambda; cần nhiều method hoặc field riêng mới dùng anonymous class.

## Câu hỏi nối tiếp

- **`this` trong anonymous class khác lambda ở đâu?** Trong lambda, `this` là object bao ngoài. Trong anonymous class, `this` là chính object của class không tên đó.
- **Tránh rò bộ nhớ từ listener thế nào?** Huỷ đăng ký khi xong việc, hoặc dùng static nested class và chỉ truyền vào dữ liệu cần.
- **Bẫy:** Nói class lồng nào cũng giữ outer là sai với static nested, và cũng sai với anonymous class viết trong method `static`.
