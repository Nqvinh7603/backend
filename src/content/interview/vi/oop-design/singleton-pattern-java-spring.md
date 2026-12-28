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

Có ba cách viết thread-safe: enum (an toàn nhất), holder class, và double-checked locking với `volatile`. Singleton của Spring thì khác: mỗi container giữ một bean, trong một JVM vẫn có thể có nhiều bản.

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

## 1. Hai thread cùng gọi `getInstance()` tạo hai singleton

App vừa khởi động, hai thread cùng gọi `getInstance()`. Cả hai thấy `instance == null` nên mỗi bên `new` một `IdGenerator`, và hai bộ đếm đều bắt đầu từ 1. Hai đơn hàng cùng mang id 1.

Constructor `private` chỉ ngăn code bên ngoài gọi `new`. Dòng `if (instance == null) instance = new IdGenerator()` nằm bên trong class, nên phải tự lo nhiều thread.

## 2. Ba cách viết singleton an toàn với nhiều thread

```java
public enum IdGenerator { INSTANCE; public long next() { ... } }   // 1. enum
private static class Holder { static final Config I = new Config(); }   // 2. holder: JVM lo khoá
private static volatile Registry instance;   // 3. DCL: thiếu volatile thì
// thread khác có thể thấy object chưa khởi tạo xong
```

Cứ bắt đầu bằng enum. Enum không `extends` được class khác, khi cần thì dùng holder: JVM chỉ tạo `Config` ở lần gọi đầu và tự khoá khi tạo. Double-checked locking dài hơn, chủ yếu cần hiểu để đọc code cũ.

## 3. Reflection và serialization tạo được singleton thứ hai

Reflection gọi `setAccessible(true)` là vượt qua `private`. Serialize rồi deserialize cũng ra object thứ hai, trừ khi class có `readResolve()` trả lại bản cũ. Với enum, JVM chặn cả hai đường này.

Nhiều classloader thì khó chặn, vì mỗi cái có bản riêng.

## 4. Singleton trong Spring tính theo bean

Spring giữ một object cho mỗi định nghĩa bean trong mỗi `ApplicationContext`. Mọi thread dùng chung bean đó, vì vậy đừng để state thay đổi trong field; xem [Bean scope và singleton có thread-safe không](https://steelreed.com/interview/spring-boot/spring-bean-scopes-singleton-thread-safety/).

## Câu hỏi nối tiếp

- **Có nên tự viết singleton trong app Spring?** Hiếm khi. Để container quản lý.
- **Vì sao singleton hay bị chê?** Nó là biến toàn cục: dependency bị ẩn, khó thay khi test.
- **Bẫy:** Để một `HashMap` hay biến đếm trong bean Spring vì tin rằng singleton đã thread-safe. Nhiều request ghi cùng lúc là mất dữ liệu.
