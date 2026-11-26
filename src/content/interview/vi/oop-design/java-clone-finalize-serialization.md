---
title: "Vì sao nên tránh clone(), finalize() và Java serialization? Dùng gì thay?"
level: mid
access: free
order: 170
tags: [java, object-lifecycle, serialization]
posts: [tao-object-static-factory-builder-singleton]
related: [static-factory-vs-builder, singleton-pattern-java-spring]
---

## Trả lời ngắn

Cả ba đều là cơ chế tạo hoặc huỷ object **ngoài constructor** với hợp đồng mong manh. `clone()` mặc định là shallow copy, `Cloneable` là marker interface kỳ quặc và không hợp với field `final`. `finalize()` không biết khi nào chạy, có thể không bao giờ chạy, làm chậm GC và đã deprecated for removal (Java 18, JEP 421). Java serialization là bề mặt tấn công lớn (deserialization gadget chain) và gắn chặt format với cấu trúc class. Thay bằng copy constructor/factory, `try-with-resources`/`Cleaner`, và JSON/Protobuf.

## Giải thích sâu

### clone()
```java
Order copy = original.clone();      // items vẫn là cùng một List -> sửa copy làm hỏng original
Order copy2 = Order.copyOf(original); // copy constructor/factory: tường minh, deep copy chỗ cần
```
`clone()` bỏ qua constructor (invariant không được kiểm), trả `Object`, ném checked `CloneNotSupportedException`. Tốt nhất: dùng object bất biến (record, `List.copyOf`) thì không cần copy.

### finalize()
GC chạy finalizer trên một thread riêng, không đảm bảo thời điểm; object có finalizer sống thêm ít nhất một chu kỳ GC, có thể gây OOM khi tạo nhanh. Đóng file/socket/connection bằng `AutoCloseable` + `try-with-resources`; lưới an toàn cuối cùng dùng `java.lang.ref.Cleaner`.

### Java serialization
- `Serializable` là marker; `transient` loại field khỏi stream; `serialVersionUID` quyết định tương thích phiên bản — không khai báo thì compiler tự tính, thêm một method là `InvalidClassException`.
- Deserialize dữ liệu không tin cậy có thể dẫn tới remote code execution (các lỗ hổng Apache Commons Collections). Nếu buộc dùng, đặt `ObjectInputFilter` (Java 9+).
- Dữ liệu đi qua mạng/cache/queue nên dùng JSON (Jackson), Protobuf/Avro — có schema rõ, đa ngôn ngữ, tiến hoá có kiểm soát.

## Mẹo trả lời / Câu hỏi nối tiếp

- Cache Redis bằng `JdkSerializationRedisSerializer` là cái bẫy: đổi class là đọc cache cũ lỗi; chuyển sang JSON serializer.
- Hay hỏi tiếp: deep copy vs shallow copy, và vì sao bất biến loại bỏ nhu cầu copy.
- Senior: nhắc deserialization tạo object không qua constructor, nên invariant bị bỏ qua — cần `readObject` validate hoặc serialization proxy.
- **Hiểu lầm thường gặp:** "`finalize()` giống destructor C++". Không có đảm bảo thời điểm hay việc nó có chạy.
