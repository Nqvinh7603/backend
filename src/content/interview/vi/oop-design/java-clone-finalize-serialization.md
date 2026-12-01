---
title: "Vì sao nên tránh clone(), finalize() và Java serialization? Dùng gì thay?"
level: mid
access: free
order: 350
subtopic: creational-patterns
tags: [java, object-lifecycle, serialization]
posts: [tao-object-static-factory-builder-singleton]
related: [static-factory-vs-builder, singleton-pattern-java-spring, prototype-pattern-shallow-deep-copy]
quiz:
  question: "Một object giữ file handle cần được đóng chắc chắn khi dùng xong. Cách nào đúng?"
  options:
    - "Override `finalize()` để đóng khi GC thu hồi object"
    - "Cài `AutoCloseable` và dùng try-with-resources"
    - "Gọi `System.gc()` sau khi dùng để `finalize()` chạy"
    - "Lưu object vào field `static` để đóng khi JVM tắt"
  answer: 1
  why: "Try-with-resources đóng tài nguyên ngay khi ra khỏi khối, kể cả khi có exception. `finalize()` không biết khi nào chạy, có thể không bao giờ chạy, và đã deprecated for removal."
---

## Trả lời ngắn

Cả ba đều **tạo hoặc huỷ object đi vòng qua constructor** với hợp đồng mong manh. Thay bằng **copy constructor/factory**, **try-with-resources/`Cleaner`** và **JSON/Protobuf**.

| Cơ chế | Vấn đề chính |
|---|---|
| `clone()` | mặc định shallow copy, `Cloneable` là marker kỳ quặc, không hợp field `final` |
| `finalize()` | không biết khi nào chạy, có thể không bao giờ chạy, làm chậm GC |
| Java serialization | bề mặt tấn công lớn, format gắn chặt cấu trúc class |

**3 ý phải nói:**

1. `clone()` nông → dùng **copy constructor/factory** hoặc **object bất biến**.
2. `finalize()` đã **deprecated for removal** (Java 18, JEP 421) → **try-with-resources**, `Cleaner`.
3. Java serialization nguy hiểm → **JSON, Protobuf**; cả ba đều **đi vòng qua constructor** nên bỏ qua invariant.

## 1. `clone()` có vấn đề gì?

`clone()` mặc định là **shallow copy**: `items` của bản copy vẫn là cùng một List, sửa bản copy làm hỏng bản gốc. Shallow và deep copy khác nhau ra sao ở câu [Prototype pattern, shallow copy và deep copy](/interview/oop-design/prototype-pattern-shallow-deep-copy/).

- **Bỏ qua constructor**: invariant không được kiểm.
- **Trả `Object`**, ném checked `CloneNotSupportedException`.
- **Thay**: copy constructor/factory (`Order.copyOf(original)`), tường minh, deep copy chỗ cần.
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

## Câu hỏi nối tiếp

- **Cache Redis với `JdkSerializationRedisSerializer` có sao không?** Đổi class là đọc cache cũ lỗi; chuyển sang JSON serializer.
- **Deserialization và invariant?** Deserialization tạo object không qua constructor, nên invariant bị bỏ qua; cần `readObject` validate hoặc serialization proxy.
- **Bẫy:** "`finalize()` giống destructor C++." Không đảm bảo thời điểm, cũng không đảm bảo có chạy.

::::deep[Chi tiết Serializable]
- `Serializable` chỉ là marker interface, không có method.
- `transient` loại field khỏi stream.
::::
