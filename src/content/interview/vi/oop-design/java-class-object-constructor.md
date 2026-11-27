---
title: "Class, object và constructor trong Java khác nhau thế nào?"
level: junior
access: free
order: 10
tags: [oop, constructor, class]
posts: [lap-trinh-huong-doi-tuong]
related: [java-static-vs-instance-members, java-object-initialization-order]
---

## Trả lời ngắn

Class là bản thiết kế (kiểu dữ liệu: field + method), object là một thể hiện cụ thể của class nằm trên heap, có state riêng. Constructor là khối code đặc biệt chạy khi tạo object bằng `new`: cùng tên class, không có kiểu trả về, không được kế thừa. Nếu class không khai báo constructor nào, compiler tự thêm một default constructor không tham số.

## Giải thích sâu

### Constructor khác method thường

| | Constructor | Method |
|---|---|---|
| Tên | Trùng tên class | Tùy ý |
| Kiểu trả về | Không có (kể cả `void`) | Bắt buộc |
| Kế thừa / override | Không | Có |
| Gọi | Qua `new`, `this(...)`, `super(...)` | Qua tham chiếu object/class |

- Default constructor chỉ xuất hiện khi class **không có constructor nào**. Thêm `User(String name)` là mất `User()` ngay, framework cần no-arg constructor (JPA, Jackson) sẽ lỗi.
- Mọi constructor gọi đúng một `this(...)` hoặc `super(...)`; không ghi thì compiler chèn `super()`. Đến Java 24 lời gọi này phải là dòng đầu; từ Java 25 (JEP 513) được đặt trước nó các lệnh không dùng `this` (ví dụ kiểm tra tham số). Dù vậy vẫn **không thể gọi cả hai** trong cùng một constructor.

```java
class User {
    private final String name;
    private final int age;
    User(String name) { this(name, 0); }      // ủy quyền cho constructor khác
    User(String name, int age) {               // ngầm gọi super()
        this.name = name; this.age = age;
    }
}
```

### Các cách tạo object ngoài `new`
Reflection (`Constructor.newInstance`), `clone()`, deserialization, static factory (`List.of`), và trong Spring là container tạo bean. Mọi class đều kế thừa `Object` với `equals`, `hashCode`, `toString`, `getClass`, `clone`, `wait/notify/notifyAll`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hay hỏi tiếp: "Constructor có thể `private` không?" Có, dùng cho singleton, static factory, utility class.
- Gọi `this(...)` để gom logic khởi tạo về một constructor chính, tránh lặp code.
- Ý ghi điểm: deserialization và `clone()` tạo object **không qua constructor**, nên invariant kiểm tra trong constructor có thể bị bỏ qua.
- **Hiểu lầm thường gặp:** "Constructor là method trả về `void`". Không, nó không phải method và không có kiểu trả về.
