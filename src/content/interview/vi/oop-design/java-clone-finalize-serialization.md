---
title: "Vì sao nên tránh clone(), finalize() và Java serialization? Dùng gì thay?"
level: mid
access: free
order: 350
subtopic: creational-patterns
tags: [java, object-lifecycle, serialization]
posts: [tao-object-static-factory-builder-singleton]
related: [static-factory-vs-builder, singleton-pattern-java-spring]
---

## Trả lời ngắn

Cả ba đều **tạo hoặc huỷ object ngoài constructor** với hợp đồng mong manh. **`clone()`** mặc định là shallow copy, `Cloneable` là marker interface kỳ quặc, không hợp với field `final`. **`finalize()`** không biết khi nào chạy, có thể không bao giờ chạy, làm chậm GC, đã **deprecated for removal** (Java 18, [JEP 421](https://openjdk.org/jeps/421)). **Java serialization** là bề mặt tấn công lớn và gắn chặt format với cấu trúc class. Thay bằng **copy constructor/factory**, **try-with-resources/`Cleaner`**, và **JSON/Protobuf**.

## 1. `clone()` có vấn đề gì?

```java
Order copy = original.clone();          // items vẫn là cùng một List: sửa copy làm hỏng original
Order copy2 = Order.copyOf(original);   // copy constructor/factory: tường minh, deep copy chỗ cần
```

- **Bỏ qua constructor**: invariant không được kiểm.
- **Trả `Object`**, ném checked `CloneNotSupportedException`.
- **Tốt nhất**: dùng object bất biến (record, `List.copyOf`), khỏi cần copy.

## 2. `finalize()` có vấn đề gì?

- GC chạy finalizer trên **thread riêng**, **không đảm bảo thời điểm**.
- Object có finalizer **sống thêm ít nhất một chu kỳ GC**; tạo nhanh có thể gây OOM.
- **Thay**: `AutoCloseable` + try-with-resources cho file/socket/connection; `java.lang.ref.Cleaner` làm lưới an toàn cuối cùng.

## 3. Java serialization có vấn đề gì?

- **`serialVersionUID`** quyết định tương thích phiên bản; không khai báo thì compiler tự tính, thêm một method là `InvalidClassException`.
- **Bảo mật**: deserialize dữ liệu không tin cậy có thể dẫn tới remote code execution (gadget chain, ví dụ các lỗ hổng Apache Commons Collections). Buộc dùng thì đặt **`ObjectInputFilter`** (Java 9+).
- **Thay**: dữ liệu qua mạng/cache/queue dùng **JSON** (Jackson), **Protobuf/Avro**: có schema rõ, đa ngôn ngữ, tiến hoá có kiểm soát.

## 4. Tóm lại dùng gì thay?

| Cơ chế cũ | Thay bằng |
|---|---|
| `clone()` | copy constructor/factory, object bất biến |
| `finalize()` | try-with-resources, `Cleaner` |
| Java serialization | JSON, Protobuf, Avro |

## Tóm tắt

- Cả ba đi vòng qua constructor, hợp đồng mong manh.
- `clone()` nông; dùng copy factory hoặc bất biến.
- `finalize()` không đảm bảo chạy; dùng try-with-resources.
- Java serialization nguy hiểm; dùng JSON/Protobuf.

## Câu hỏi nối tiếp

- **Cache Redis với `JdkSerializationRedisSerializer` có sao không?** Đổi class là đọc cache cũ lỗi; chuyển sang JSON serializer.
- **Deserialization và invariant?** Deserialization tạo object không qua constructor, nên invariant bị bỏ qua; cần `readObject` validate hoặc serialization proxy.
- **Bẫy:** "`finalize()` giống destructor C++." Không đảm bảo thời điểm, cũng không đảm bảo có chạy.

::::deep[Chi tiết Serializable]
- `Serializable` chỉ là marker interface, không có method.
- `transient` loại field khỏi stream.
- Deep copy khác shallow copy: shallow chỉ copy tham chiếu; deep copy tạo bản sao độc lập cho cả object con. Object bất biến loại bỏ nhu cầu cả hai.
::::
