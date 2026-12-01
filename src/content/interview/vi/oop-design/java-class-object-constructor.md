---
title: "Class, object và constructor trong Java khác nhau thế nào?"
level: junior
access: free
order: 110
subtopic: oop-basics
tags: [oop, constructor, class]
posts: [lap-trinh-huong-doi-tuong]
related: [java-static-vs-instance-members, java-object-initialization-order]
quiz:
  question: "`class User { User(String name) { ... } }` và không có constructor nào khác. Gọi `new User()` thì sao?"
  options:
    - "Lỗi compile: khai báo constructor có tham số làm mất default constructor"
    - "Chạy được, `name` được gán `null`"
    - "Chạy được, vì compiler luôn thêm constructor không tham số"
    - "Compile được nhưng ném `NoSuchMethodException` lúc chạy"
  answer: 0
  why: "Compiler chỉ thêm default constructor khi class không khai báo constructor nào. Đã khai báo `User(String)` thì `new User()` không tồn tại, lỗi ngay lúc compile."
---

## Trả lời ngắn

**Class** là **bản thiết kế** (field + method); **object** là **một thể hiện cụ thể** trên heap, có state riêng. **Constructor** chạy **khi tạo object bằng `new`**: cùng tên class, không có kiểu trả về, không được kế thừa.

```mermaid
flowchart TD
  C["Class: bản thiết kế"] -->|"new"| K["Constructor chạy"]
  K --> O1["Object 1 trên heap"]
  K --> O2["Object 2 trên heap"]
  C -->|"không khai báo constructor"| D["Compiler thêm<br/>default constructor"]
```

**3 ý phải nói:**

1. **Class = bản thiết kế**; **object = thể hiện** trên heap, mỗi object có state riêng.
2. Constructor: **cùng tên class, không kiểu trả về, không được kế thừa**; gọi nhau bằng `this(...)`, gọi cha bằng `super(...)`.
3. Không khai báo constructor thì compiler thêm **default constructor**; khai báo constructor có tham số là **mất nó**.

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

## Câu hỏi nối tiếp

- **Constructor `private` được không?** Được: singleton, static factory, utility class.
- **Vì sao dùng `this(...)`?** Gom logic khởi tạo về một constructor chính, tránh lặp.
- **Object có luôn đi qua constructor?** Không: deserialization và `clone()` tạo object **không qua constructor**, nên invariant kiểm tra trong constructor có thể bị bỏ qua.
- **Bẫy:** "Constructor là method trả về `void`." Nó không phải method và không có kiểu trả về.
