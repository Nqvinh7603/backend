---
title: "Vì sao nên tránh clone(), finalize() và Java serialization? Dùng gì thay?"
level: mid
access: pro
order: 350
subtopic: creational-patterns
tier: extended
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
  wrong:
    - "`finalize()` không biết khi nào chạy, có thể không bao giờ chạy, và đã bị deprecated."
    - "`System.gc()` chỉ là gợi ý cho JVM, không bảo đảm GC chạy hay `finalize()` được gọi."
    - "Field `static` giữ object sống mãi, nên file handle mở suốt đời JVM thay vì đóng khi dùng xong."
---

## Trả lời ngắn

Cả ba **tạo hoặc huỷ object đi vòng qua constructor**, dễ hỏng. Thay bằng **copy constructor**, **try-with-resources** và **JSON/Protobuf**.

| Cơ chế | Vấn đề chính |
|---|---|
| `clone()` | mặc định shallow copy, `Cloneable` là marker kỳ quặc, không hợp field `final` |
| `finalize()` | không biết khi nào chạy, có thể không bao giờ chạy, làm chậm GC |
| Java serialization | bề mặt tấn công lớn, format gắn chặt cấu trúc class |

**3 ý phải nói:**

1. `clone()` copy nông: dùng copy constructor.
2. `finalize()` sắp bị xoá: dùng try-with-resources.
3. Java serialization nguy hiểm: dùng JSON.

## 1. `clone()` hỏng ở đâu?

Giống photo một tập hồ sơ mà kẹp chung một tờ gốc: sửa tờ đó ở bản sao thì bản gốc cũng đổi. `clone()` mặc định copy nông, list bên trong vẫn là một.
- Thay bằng copy constructor hoặc factory: `Order.copyOf(original)`.
- Tốt nhất dùng immutable object (record, `List.copyOf`), khỏi phải copy.

## 2. `finalize()` hỏng ở đâu?

- Chạy trên một thread finalizer riêng, **không biết lúc nào**, có thể không chạy.
- Object có finalizer sống lâu hơn, tạo nhiều dễ hết bộ nhớ. Đã deprecated để xoá (Java 18).

```java
try (var in = Files.newInputStream(path)) {   // đóng ngay khi ra khỏi khối, kể cả khi lỗi
    process(in);
}
```

## 3. Java serialization hỏng ở đâu?

- **Bảo mật**: deserialize dữ liệu lạ có thể chạy code từ xa. Buộc dùng thì đặt `ObjectInputFilter`.
- **Phiên bản**: thêm một method mà quên `serialVersionUID` là đọc dữ liệu cũ lỗi.
- Thay bằng **JSON** (Jackson) hoặc **Protobuf**: có schema, đa ngôn ngữ.

## Câu hỏi nối tiếp

- **Cache Redis dùng `JdkSerializationRedisSerializer` có sao?** Đổi class là đọc cache cũ lỗi; chuyển sang JSON.
- **Shallow và deep copy khác gì?** Xem [Prototype pattern, shallow copy và deep copy](https://steelreed.com/interview/oop-design/prototype-pattern-shallow-deep-copy/).
- **Bẫy:** "`finalize()` giống destructor C++." Không đảm bảo lúc nào chạy, cũng không đảm bảo có chạy.
