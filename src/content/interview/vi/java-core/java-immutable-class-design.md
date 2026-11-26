---
title: "Làm sao viết một class bất biến? Record có bất biến hoàn toàn không?"
level: mid
access: free
order: 250
tags: [immutability, record, design]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, equals-hashcode-contract, java-string-immutability-string-pool]
---

## Trả lời ngắn

Field `private final`, không setter, class `final` (hoặc constructor private kèm factory) để lớp con không phá, copy phòng thủ mọi field mutable khi nhận vào và khi trả ra, và method "sửa" trả về object mới (`withX`). Object bất biến thread-safe miễn phí, làm key `HashMap` an toàn, dễ cache và dễ suy luận. Record sinh sẵn field final, constructor, `equals`/`hashCode`/`toString`, nhưng chỉ bất biến nông: component là `List` mutable thì vẫn sửa được từ ngoài.

## Giải thích sâu

```java
public record Order(String id, List<String> items, Instant createdAt) {
    public Order {                                  // compact constructor
        Objects.requireNonNull(id);
        items = List.copyOf(items);                 // copy phòng thủ + bất biến
    }
    public Order withItem(String item) {
        var next = new ArrayList<>(items); next.add(item);
        return new Order(id, next, createdAt);
    }
}
```

Nếu không copy, caller giữ tham chiếu tới list gốc và `list.add(...)` sau khi tạo record sẽ đổi trạng thái "bất biến". `List.copyOf` vừa copy vừa trả list không sửa được; `Collections.unmodifiableList` chỉ là view, list gốc đổi thì view đổi theo.

Kiểu thời gian `java.time` (`Instant`, `LocalDate`) đã bất biến, không cần copy; `Date` cũ thì mutable, phải copy.

Record khác class tự viết ở chỗ: không kế thừa được class khác (đã kế thừa `java.lang.Record`), luôn `final`, không thêm được instance field ngoài component, accessor là `id()` chứ không phải `getId()`. Bù lại ít code, ít bug `equals`.

Chi phí: mỗi lần "sửa" tạo object mới. Với object nhỏ, GC thế hệ trẻ dọn rất rẻ; với cấu trúc lớn đổi liên tục thì dùng builder hoặc biến mutable cục bộ rồi đóng băng ở cuối.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Record làm JPA entity được không?" → không phù hợp (entity cần constructor rỗng, mutable, proxy); record hợp cho DTO, value object, projection.
- Ý Senior: chia sẻ object bất biến giữa thread không cần `volatile` hay lock, nhờ đảm bảo của field `final` trong Java Memory Model (khi `this` không lộ ra trong constructor).
- Jackson 2.12+ deserialize record trực tiếp.
- **Hiểu lầm thường gặp:** "Có `final` ở mọi field là bất biến". Field `final` trỏ tới object mutable vẫn để lộ trạng thái đổi được.
