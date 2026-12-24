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
  wrong:
    - "Không có constructor không tham số nào để chạy, nên chưa tới bước gán `name`."
    - "Compiler chỉ thêm constructor không tham số khi class không khai báo constructor nào."
    - "Compiler tìm constructor ngay lúc compile và báo lỗi. `NoSuchMethodException` chỉ gặp khi tìm bằng reflection."
---

## Trả lời ngắn

**Class** là **bản thiết kế**; **object** là **một thể hiện cụ thể** trên heap, có state riêng. **Constructor** chạy khi `new`: cùng tên class, không kiểu trả về, không được kế thừa.

```mermaid
flowchart TD
  C["Class: bản thiết kế"] -->|"new"| K["Constructor chạy"]
  K --> O1["Object 1 trên heap"]
  K --> O2["Object 2 trên heap"]
  C -->|"không khai báo constructor"| D["Compiler thêm<br/>default constructor"]
```

**3 ý phải nói:**

1. Một class tạo được nhiều object.
2. Constructor không có kiểu trả về.
3. Có constructor có tham số là mất default constructor.

## 1. Ba thứ khác nhau thế nào?

Giống bản vẽ nhà (class), những ngôi nhà xây theo bản vẽ (object), và đội thợ dựng nhà lúc xây (constructor). Mỗi nhà sơn màu riêng: mỗi object có state riêng.

| Tiêu chí | Constructor | Method |
|---|---|---|
| Tên | trùng tên class | tuỳ ý |
| Kiểu trả về | không có, kể cả `void` | bắt buộc |
| Kế thừa | không | có |

## 2. Default constructor biến mất khi nào?

Compiler chỉ thêm `User()` khi class **không có constructor nào**. Thêm `User(String name)` là `new User()` lỗi compile; JPA, Jackson cần constructor không tham số sẽ hỏng.

## 3. `this(...)` và `super(...)` dùng thế nào?

```java
class User {
    private final String name; private final int age;
    User(String name) { this(name, 0); }                  // gọi constructor khác
    User(String name, int age) { this.name = name; this.age = age; }   // ngầm gọi super()
}
```

Mỗi constructor gọi **một** trong hai; không ghi thì compiler chèn `super()`. Từ Java 25 được đặt lệnh kiểm tra tham số trước lời gọi này.

## Câu hỏi nối tiếp

- **Constructor `private` được không?** Được: singleton, static factory, class tiện ích.
- **Object luôn đi qua constructor?** Không: `clone()` và deserialization bỏ qua constructor.
- **Bẫy:** "Constructor là method trả về `void`." Nó không phải method và không có kiểu trả về.
