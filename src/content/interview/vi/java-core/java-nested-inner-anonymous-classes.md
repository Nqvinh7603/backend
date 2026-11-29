---
title: "Static nested class, inner class, local class và anonymous class khác nhau thế nào?"
level: junior
access: free
order: 430
subtopic: classes-enums-records
tags: [nested-class, oop]
posts: [nested-class-va-lambda]
related: [lambda-this-and-effectively-final, inner-class-lambda-memory-leak, java-immutable-class-design]
---

## Trả lời ngắn

**Static nested class không giữ tham chiếu tới object bên ngoài**, tạo độc lập như class thường. **Inner class** (non-static) gắn với một instance và **giữ ngầm `Outer.this`**. **Local class** khai báo trong method, có tên; **anonymous class** không tên, khai báo và tạo cùng lúc. Mặc định chọn **static nested**, trừ khi thật sự cần instance của outer.

## 1. Bốn loại trông thế nào?

```java
public class Order {
    private final List<Line> lines = new ArrayList<>();

    static class Builder { /* không cần Order instance */ }
    class LineView { int count() { return lines.size(); } }   // dùng Order.this.lines
}

Order.Builder b = new Order.Builder();
Order.LineView v = new Order().new LineView();   // tạo inner class từ bên ngoài

Comparator<String> byLen = new Comparator<>() {   // anonymous class
    public int compare(String a, String b) { return a.length() - b.length(); }
};
```

## 2. Khác nhau ở đâu, dùng khi nào?

| Loại | Giữ `Outer.this` | Có tên | Dùng khi |
|---|---|---|---|
| Static nested | không | có | Builder, DTO con, helper gắn với outer |
| Inner | có | có | Iterator duyệt dữ liệu của outer |
| Local | có (nếu trong method instance) | có | logic nhỏ dùng nhiều lần trong một method |
| Anonymous | có (nếu trong method instance) | không | callback một lần, nay thường thay bằng lambda |

## 3. Vì sao Builder là static nested?

- Builder phải được tạo **trước khi** object outer tồn tại: `new Order.Builder()...build()`.
- Không nên giữ tham chiếu thừa tới outer.

## 4. Anonymous class khác lambda ở đâu?

- **Phạm vi**: lambda chỉ dùng cho functional interface; anonymous class có thể có state, nhiều method.
- **`this`**: anonymous class có `this` riêng; `this` trong lambda là class bao ngoài.
- **Sinh code**: lambda dùng `invokedynamic`, không có file `.class` riêng.
- **Giống nhau**: cả hai chỉ capture biến cục bộ effectively final.

## Tóm tắt

- Static nested: không giữ outer, là lựa chọn mặc định.
- Inner, local, anonymous (trong ngữ cảnh instance) giữ ngầm `Outer.this`.
- Builder là static nested.
- Anonymous class một lần nay thường thay bằng lambda.

## Câu hỏi nối tiếp

- **Inner class gây rò rỉ bộ nhớ thế nào?** Nó giữ outer; nếu inner sống lâu hơn (listener, cache, thread) thì outer không được GC.
- **Java 16 đổi gì?** Inner class được khai báo member static; record lồng nhau luôn ngầm static.
- **Bẫy:** "Nested class nào cũng giữ tham chiếu tới outer." Chỉ inner (non-static), local và anonymous trong ngữ cảnh instance.
