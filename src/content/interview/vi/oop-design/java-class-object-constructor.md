---
title: "Class, object và constructor trong Java khác nhau thế nào?"
level: junior
access: free
order: 110
subtopic: oop-basics
tags: [oop, constructor, class]
posts: [lap-trinh-huong-doi-tuong]
related: [java-static-vs-instance-members, java-object-initialization-order]
---

## Trả lời ngắn

**Class** là **bản thiết kế** (kiểu dữ liệu: field + method); **object** là **một thể hiện cụ thể** của class, nằm trên heap, có state riêng. **Constructor** là khối code đặc biệt **chạy khi tạo object bằng `new`**: cùng tên class, không có kiểu trả về, không được kế thừa. Class không khai báo constructor nào thì compiler **tự thêm default constructor không tham số**.

## 1. Constructor khác method thường ở đâu?

| Tiêu chí | Constructor | Method |
|---|---|---|
| Tên | trùng tên class | tuỳ ý |
| Kiểu trả về | không có (kể cả `void`) | bắt buộc |
| Kế thừa / override | Không | Có |
| Gọi qua | `new`, `this(...)`, `super(...)` | tham chiếu object/class |

## 2. Default constructor biến mất khi nào?

Default constructor chỉ có khi class **không có constructor nào**. Thêm `User(String name)` là **mất `User()` ngay**; framework cần no-arg constructor (JPA, Jackson) sẽ lỗi.

## 3. `this(...)` và `super(...)` dùng thế nào?

```java
class User {
    private final String name;
    private final int age;
    User(String name) { this(name, 0); }      // uỷ quyền cho constructor khác
    User(String name, int age) {              // ngầm gọi super()
        this.name = name; this.age = age;
    }
}
```

- Mỗi constructor gọi **đúng một** `this(...)` **hoặc** `super(...)`; không ghi thì compiler chèn `super()`.
- **Tới Java 24**: lời gọi này phải là dòng đầu.
- **Từ Java 25** ([JEP 513](https://openjdk.org/jeps/513)): được đặt **trước** nó các lệnh không dùng `this` (ví dụ kiểm tra tham số).
- Vẫn **không gọi được cả hai** trong một constructor.

## 4. Có cách tạo object nào ngoài `new`?

- Reflection (`Constructor.newInstance`).
- `clone()`, deserialization.
- Static factory (`List.of`).
- Spring container tạo bean.

Mọi class kế thừa `Object` với `equals`, `hashCode`, `toString`, `getClass`, `clone`, `wait/notify/notifyAll`.

## Tóm tắt

- Class = bản thiết kế; object = thể hiện trên heap.
- Constructor: cùng tên class, không kiểu trả về, không kế thừa.
- Có constructor tham số là mất default constructor.
- Java 25: được viết lệnh trước `super(...)`/`this(...)`.

## Câu hỏi nối tiếp

- **Constructor `private` được không?** Được: singleton, static factory, utility class.
- **Vì sao dùng `this(...)`?** Gom logic khởi tạo về một constructor chính, tránh lặp.
- **Object có luôn đi qua constructor?** Không: deserialization và `clone()` tạo object **không qua constructor**, nên invariant kiểm tra trong constructor có thể bị bỏ qua.
- **Bẫy:** "Constructor là method trả về `void`." Nó không phải method và không có kiểu trả về.
