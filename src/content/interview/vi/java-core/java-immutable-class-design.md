---
title: "Làm sao viết một class bất biến? Record có bất biến hoàn toàn không?"
level: mid
access: free
order: 450
subtopic: classes-enums-records
tags: [immutability, record, design]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, equals-hashcode-contract, java-string-immutability-string-pool]
---

## Trả lời ngắn

Class bất biến (immutable) cần: **field `private final`, không setter, class `final`**, **copy phòng thủ** field mutable khi nhận vào và trả ra, method "sửa" trả **object mới**. Đổi lại được thread-safe miễn phí, làm key `HashMap` an toàn, dễ cache. **Record chỉ bất biến nông**: component là `List` mutable thì vẫn sửa được từ ngoài.

## 1. Năm quy tắc viết class bất biến?

- **`private final`** cho mọi field.
- **Không setter**.
- **Class `final`** (hoặc constructor private + factory) để lớp con không phá.
- **Copy phòng thủ** (defensive copy) field mutable khi nhận và khi trả.
- **Method "sửa" trả object mới** (`withX`).

## 2. Record có bất biến hoàn toàn không?

Không. Record sinh sẵn field final, constructor, `equals`/`hashCode`/`toString`, nhưng chỉ khoá tham chiếu.

```java
public record Order(String id, List<String> items, Instant createdAt) {
    public Order {                         // compact constructor
        Objects.requireNonNull(id);
        items = List.copyOf(items);        // copy + không sửa được
    }
    public Order withItem(String item) {
        var next = new ArrayList<>(items); next.add(item);
        return new Order(id, next, createdAt);
    }
}
```

Thiếu `List.copyOf`, caller vẫn giữ list gốc và `list.add(...)` sẽ đổi record.

## 3. `List.copyOf` khác `unmodifiableList` ở đâu?

| Tiêu chí | `List.copyOf` | `Collections.unmodifiableList` |
|---|---|---|
| Copy dữ liệu | Có | Không, chỉ là view |
| List gốc đổi thì | Không ảnh hưởng | View đổi theo |
| Nhận `null` | Không | Có |

`java.time` (`Instant`, `LocalDate`) đã bất biến, không cần copy; `Date` cũ mutable, phải copy.

## 4. Record khác class tự viết thế nào?

- Không kế thừa class khác (đã kế thừa `java.lang.Record`), luôn `final`.
- Không thêm instance field ngoài component.
- Accessor là `id()`, không phải `getId()`.
- Bù lại: ít code, ít bug `equals`.

## Tóm tắt

- `private final` + không setter + class `final` + copy phòng thủ + `withX`.
- Bất biến = thread-safe, key an toàn, dễ cache.
- Record bất biến nông; copy collection trong compact constructor.
- `List.copyOf` copy thật; `unmodifiableList` chỉ là view.

## Câu hỏi nối tiếp

- **Record làm JPA entity được không?** Không hợp: entity cần constructor rỗng, mutable, proxy. Record hợp cho DTO, value object, projection.
- **Chia sẻ object bất biến giữa thread có cần `volatile`?** Không, nhờ đảm bảo của field `final` trong Java Memory Model (khi `this` không lộ ra trong constructor).
- **Tạo object mới mỗi lần sửa có tốn không?** Object nhỏ thì GC thế hệ trẻ dọn rất rẻ; cấu trúc lớn đổi liên tục thì dùng builder hoặc biến mutable cục bộ rồi đóng băng ở cuối.
- **Bẫy:** "Mọi field `final` là bất biến." Field `final` trỏ tới object mutable vẫn để lộ trạng thái đổi được.

::::deep[Jackson và record]
Jackson 2.12+ deserialize record trực tiếp qua canonical constructor, không cần setter hay constructor rỗng.
::::
