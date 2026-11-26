---
title: "Static nested class, inner class, local class và anonymous class khác nhau thế nào?"
level: junior
access: free
order: 150
tags: [nested-class, oop]
posts: [nested-class-va-lambda]
related: [lambda-this-and-effectively-final, inner-class-lambda-memory-leak, java-immutable-class-design]
---

## Trả lời ngắn

Static nested class không giữ tham chiếu tới object bên ngoài, tạo độc lập như class thường, chỉ được truy cập member static của outer. Inner class (non-static) gắn với một instance của outer, giữ tham chiếu ngầm `Outer.this` nên đọc được field instance của outer. Local class khai báo trong method và có tên; anonymous class không tên, khai báo và tạo cùng lúc, dùng một lần. Mặc định nên chọn static nested trừ khi thật sự cần truy cập instance của outer.

## Giải thích sâu

```java
public class Order {
    private final List<Line> lines = new ArrayList<>();

    static class Builder { /* không cần Order instance */ }
    class LineView { int count() { return lines.size(); } } // dùng Order.this.lines
}

Order.Builder b = new Order.Builder();
Order order = new Order();
Order.LineView v = order.new LineView();   // cú pháp tạo inner class từ bên ngoài

Comparator<String> byLen = new Comparator<>() {   // anonymous class
    public int compare(String a, String b) { return a.length() - b.length(); }
};
```

| Loại | Giữ `Outer.this` | Có tên | Dùng khi |
|---|---|---|---|
| Static nested | không | có | Builder, DTO con, helper gắn với outer |
| Inner | có | có | Iterator duyệt dữ liệu của outer |
| Local | có (nếu trong method instance) | có | Logic nhỏ dùng nhiều lần trong một method |
| Anonymous | có (nếu trong method instance) | không | Callback một lần, nay thường thay bằng lambda |

Builder là static nested vì cần được tạo trước khi object outer tồn tại (`new Order.Builder()...build()`), và không nên giữ tham chiếu thừa.

Local và anonymous class chỉ capture được biến cục bộ effectively final, giống lambda. Khác lambda, anonymous class có `this` của riêng nó và có thể có state, nhiều method.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: inner class giữ tham chiếu ngầm tới outer, có thể làm outer không được GC nếu inner sống lâu hơn (đăng ký listener, đưa vào cache, chạy trong thread).
- Hỏi tiếp: "Anonymous class và lambda khác gì?" → lambda chỉ cho functional interface, không tạo file `.class` riêng (dùng `invokedynamic`), `this` trỏ tới class bao ngoài.
- Từ Java 16, inner class được khai báo member static, và record lồng nhau luôn ngầm static.
- **Hiểu lầm thường gặp:** "Nested class nào cũng giữ tham chiếu tới outer". Chỉ inner (non-static), local và anonymous trong ngữ cảnh instance.
