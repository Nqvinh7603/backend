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

Class mô tả field và method. Object là một thể hiện của class trên heap, có dữ liệu riêng. Constructor chạy khi `new`, trùng tên class và không được kế thừa.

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
3. Tự viết constructor là mất default constructor.

## 1. `new` tạo object và chạy constructor thế nào

Khi gọi `new User("An")`, Java cấp chỗ trên heap cho object mới, rồi chạy constructor để điền `name` và `age`. Gọi tiếp `new User("Bình")` thì có object thứ hai với `name` riêng, cùng từ class `User`.

```java
class User {
    private final String name; private final int age;
    User(String name) { this(name, 0); }                  // gọi constructor khác
    User(String name, int age) { this.name = name; this.age = age; }   // ngầm gọi super()
}
```

Constructor không ghi kiểu trả về, kể cả `void`. Lỡ viết `void User(String name)` thì nó thành một method thường, `new` không gọi tới.

## 2. Khai báo constructor làm mất default constructor

Class chưa có constructor nào thì compiler tự thêm `User()`. Viết `User(String name)` vào là bản tự thêm đó không còn, và mọi chỗ đang gọi `new User()` báo lỗi compile.

JPA cần constructor không tham số để dựng entity từ dữ liệu trong DB, nên entity phải khai báo lại nó, để `protected` là đủ. Jackson cũng cần, trừ khi nó dùng được constructor có tham số, ví dụ qua `@JsonCreator`.

## 3. `this(...)` và `super(...)` trong constructor

Trong code trên, `User(String name)` chuyển việc cho constructor hai tham số bằng `this(name, 0)`, nên phần gán field chỉ viết một lần. Constructor hai tham số không ghi gì, compiler chèn `super()` giúp.

Mỗi constructor chỉ gọi một trong hai. Từ Java 25, bạn được kiểm tra tham số trước lời gọi này; trước đó nó phải là lệnh đầu tiên.

## Câu hỏi nối tiếp

- **Constructor `private` được không?** Được: singleton, static factory, class tiện ích.
- **Object luôn đi qua constructor?** Không: `clone()` và deserialization của Java bỏ qua constructor của class đó.
- **Bẫy:** Gọi constructor là "method trả về `void`" sẽ bị hỏi vặn ngay. Nó không phải method, không có kiểu trả về và lớp con không thừa hưởng nó.
