---
title: "Viết singleton thread-safe thế nào, phá nó ra sao, và singleton của Spring khác gì?"
level: mid
access: free
order: 160
tags: [singleton, creational-pattern, spring, concurrency]
posts: [tao-object-static-factory-builder-singleton, enum-trong-database-va-api]
related: [static-factory-vs-builder, java-static-vs-instance-members, java-clone-finalize-serialization]
---

## Trả lời ngắn

Ba cách phổ biến: enum singleton (đơn giản và an toàn nhất), holder class lazy (dựa vào việc JVM khởi tạo class thread-safe), và double-checked locking với field `volatile`. Singleton có thể bị phá bằng reflection, serialization và nhiều classloader; enum chống được hai cái đầu. Singleton của Spring là "một bean trên mỗi container", do container quản lý và tiêm vào, không phải "một instance trên mỗi JVM" như pattern.

## Giải thích sâu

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
Thiếu `volatile`, thread khác có thể thấy tham chiếu khác `null` trỏ tới object chưa khởi tạo xong (do reorder).

### Phá singleton và cách chống
| Cách phá | Chống |
|---|---|
| Reflection `setAccessible(true)` gọi constructor | Constructor ném lỗi nếu đã có instance; enum bị JVM cấm |
| Serialize rồi deserialize | `readResolve()` trả về instance; enum tự xử lý |
| `clone()` | Không implement `Cloneable` |
| Nhiều classloader | Khó chống; mỗi classloader một bản |

Nhược của enum: không lazy, không kế thừa class khác được, và vẫn là global state khó thay trong test.

### Spring singleton
Mỗi `ApplicationContext` một instance cho mỗi bean definition; hai bean definition cùng class là hai instance. Bean được tiêm qua constructor nên test thay bằng mock được — ưu điểm lớn so với `getInstance()` gọi cứng. Vì dùng chung giữa các thread, bean singleton phải stateless hoặc state thread-safe.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trong ứng dụng Spring hiện đại hiếm khi tự viết singleton; để container quản lý.
- Hay hỏi tiếp: vì sao singleton bị coi là anti-pattern? Global state, coupling ẩn, khó test, vi phạm SRP (tự quản lý vòng đời).
- Senior: giải thích được happens-before của `volatile` và vì sao class initialization là thread-safe (JLS 12.4.2).
- **Hiểu lầm thường gặp:** "Spring singleton là thread-safe". Spring chỉ đảm bảo một instance; thread-safety là việc của bạn.
