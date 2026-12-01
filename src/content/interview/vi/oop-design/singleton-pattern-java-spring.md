---
title: "Viết singleton thread-safe thế nào, phá nó ra sao, và singleton của Spring khác gì?"
level: mid
access: free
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
---

## Trả lời ngắn

Ba cách thread-safe: **enum singleton** (đơn giản, an toàn nhất), **holder class lazy**, **double-checked locking** với field **`volatile`**. **Singleton của Spring** là **một bean trên mỗi container**, không phải một instance trên mỗi JVM.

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

1. Ba cách: **enum** (đơn giản, an toàn nhất), **holder class lazy** (JVM khởi tạo class thread-safe), **double-checked locking + `volatile`**.
2. Singleton bị phá bằng **reflection, serialization, nhiều classloader**; **enum chống được hai cái đầu**.
3. **Spring singleton = một bean mỗi container**, do container quản lý và tiêm được; Spring **không lo thread-safety** thay bạn.

## 1. Singleton là gì, vì sao constructor phải `private`?

Singleton đảm bảo một class **chỉ có một instance** và một điểm lấy ra dùng chung.
- **Constructor `private`**: không ai bên ngoài `new` được, chỉ class tự tạo instance của mình.
- **Dùng khi**: object đắt hoặc phải dùng chung một bản: cấu hình đọc một lần, bộ sinh id, registry, connection pool.

## 2. Eager hay lazy?

| Tiêu chí | Eager (`static final` tạo sẵn) | Lazy (tạo lần đầu gọi) |
|---|---|---|
| Lúc tạo | khi class được khởi tạo | lần đầu `getInstance()` |
| Thread-safe | sẵn, nhờ JVM | phải tự lo (holder, DCL) |
| Lỗi trong constructor | thành `ExceptionInInitializerError` | bắt và xử lý được |
| Hợp khi | object nhẹ, chắc chắn dùng | object nặng, có thể không dùng |

Lazy kiểu `if (instance == null) instance = new ...` **không thread-safe**: hai thread cùng thấy `null` và tạo hai instance.

## 3. Ba cách viết thread-safe?

```java
// 1. Enum: chống reflection và serialization miễn phí
public enum IdGenerator { INSTANCE; public long next() { ... } }

// 2. Holder: lazy, không cần lock
public final class Config {
    private Config() {}
    private static class Holder { static final Config I = new Config(); }
    public static Config get() { return Holder.I; }
}

// 3. Double-checked locking: bắt buộc volatile
private static volatile Registry instance;
static Registry get() {
    if (instance == null) synchronized (Registry.class) {
        if (instance == null) instance = new Registry();
    }
    return instance;
}
```

Thiếu `volatile`, thread khác có thể thấy tham chiếu khác `null` **trỏ tới object chưa khởi tạo xong** (do reorder).

## 4. Phá singleton bằng cách nào, chống ra sao?

| Cách phá | Chống |
|---|---|
| Reflection `setAccessible(true)` gọi constructor | constructor ném lỗi nếu đã có instance; enum bị JVM cấm |
| Serialize rồi deserialize | `readResolve()` trả về instance; enum tự xử lý |
| `clone()` | không implement `Cloneable` |
| Nhiều classloader | khó chống; mỗi classloader một bản |

Nhược của enum: không lazy, không kế thừa class khác, vẫn là global state khó thay trong test.

## 5. Singleton của Spring khác gì?

Spring singleton là **một instance cho mỗi bean definition trong mỗi `ApplicationContext`**, không phải một instance mỗi JVM: khai báo hai bean cùng class là có hai instance. Nó được tiêm qua constructor nên dễ thay bằng mock khi test. Bean dùng chung giữa các thread nên phải stateless; chi tiết ở câu [Bean scope và singleton có thread-safe không](/interview/spring-boot/spring-bean-scopes-singleton-thread-safety/).

## Câu hỏi nối tiếp

- **Có nên tự viết singleton trong ứng dụng Spring?** Hiếm khi; để container quản lý.
- **Vì sao singleton bị coi là anti-pattern?** Global state, coupling ẩn, khó test, vi phạm SRP (tự quản lý vòng đời).
- **Vì sao holder class thread-safe?** Class initialization được JVM đồng bộ (JLS 12.4.2); `volatile` tạo happens-before cho double-checked locking.
- **Bẫy:** "Spring singleton là thread-safe." Spring chỉ đảm bảo một instance; thread-safety là việc của bạn.
