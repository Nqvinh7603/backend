---
title: "Viết singleton thread-safe thế nào, phá nó ra sao, và singleton của Spring khác gì?"
level: mid
access: pro
order: 320
subtopic: creational-patterns
tags: [singleton, creational-pattern, spring, concurrency]
posts: [tao-object-static-factory-builder-singleton, enum-trong-database-va-api]
related: [static-factory-vs-builder, java-static-vs-instance-members, java-clone-finalize-serialization, spring-bean-scopes-singleton-thread-safety]
quiz:
  question: "Cách viết singleton nào chống được cả reflection lẫn việc tạo bản thứ hai qua deserialization mà không cần code thêm?"
  options:
    - "Double-checked locking với field `volatile`"
    - "Enum singleton (`enum Config { INSTANCE }`)"
    - "Holder class lazy với field `static final`"
    - "Đánh dấu class là `@Component` của Spring"
  answer: 1
  why: "Enum chống được reflection và serialization do JVM bảo đảm. Holder và double-checked locking thread-safe nhưng vẫn bị phá bằng hai cách đó; Spring singleton chỉ là một bean mỗi container."
  wrong:
    - "`volatile` chỉ lo thread-safety. Reflection vẫn gọi được constructor private, và deserialization vẫn tạo bản mới."
    - "Holder cho lazy và thread-safe, nhưng muốn chặn reflection và deserialization vẫn phải tự viết thêm, như `readResolve`."
    - "Spring chỉ bảo đảm một bean mỗi container; ai cũng `new` được class đó hoặc tạo thêm container khác."
---

## Trả lời ngắn

Ba cách thread-safe: **enum** (an toàn nhất), **holder class**, **double-checked locking** với **`volatile`**. **Singleton của Spring** là **một bean mỗi container**, không phải một instance mỗi JVM.

```mermaid
flowchart TD
  G["getInstance"] --> C1["instance null?"]
  C1 -->|"Không"| R["Trả instance"]
  C1 -->|"Có"| L["Vào synchronized"]
  L --> C2["Kiểm lại: còn null?"]
  C2 -->|"Có"| N["new, gán field volatile"]
  C2 -->|"Không"| R
  N --> R
```

**3 ý phải nói:**

1. Enum chống được reflection và serialization.
2. Double-checked locking bắt buộc `volatile`.
3. Spring không lo thread-safety thay bạn.

## 1. Singleton là gì?

Giống chủ tịch nước: cả nước chỉ có một người, ai cần thì liên hệ qua đúng một địa chỉ. Constructor `private` để không ai `new` thêm được. Dùng cho thứ đắt hoặc phải dùng chung: cấu hình, bộ sinh id, connection pool.

`if (instance == null) instance = new X()` **không thread-safe**: hai thread cùng thấy `null` và tạo hai bản.

## 2. Ba cách viết thread-safe?

```java
public enum IdGenerator { INSTANCE; public long next() { ... } }   // 1. enum
private static class Holder { static final Config I = new Config(); }   // 2. holder: JVM lo khoá
private static volatile Registry instance;   // 3. DCL: thiếu volatile thì
// thread khác có thể thấy object chưa khởi tạo xong
```

## 3. Phá singleton bằng cách nào?

| Cách phá | Chống |
|---|---|
| Reflection gọi constructor `private` | constructor ném lỗi nếu đã có bản; enum bị JVM cấm |
| Serialize rồi deserialize | `readResolve()` trả bản cũ; enum tự xử lý |
| Nhiều classloader | khó chống; mỗi classloader một bản |

## 4. Singleton của Spring khác gì?

Một bean cho mỗi định nghĩa trong mỗi `ApplicationContext`: khai báo hai bean cùng class là có hai bản. Bean được tiêm qua constructor nên dễ thay bằng mock khi test. Dùng chung giữa các thread nên phải stateless; xem [Bean scope và singleton có thread-safe không](https://steelreed.com/interview/spring-boot/spring-bean-scopes-singleton-thread-safety/).

## Câu hỏi nối tiếp

- **Có nên tự viết singleton trong app Spring?** Hiếm khi; để container quản lý.
- **Vì sao singleton bị chê?** Là biến toàn cục: dependency ẩn, khó test.
- **Bẫy:** "Spring singleton là thread-safe." Spring chỉ bảo đảm một bản; thread-safety là việc của bạn.
