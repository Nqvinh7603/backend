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

Cả ba tạo hoặc huỷ object mà không qua constructor nên dễ sai. Thay bằng copy constructor, try-with-resources và JSON hoặc Protobuf.

| Cơ chế | Vấn đề chính |
|---|---|
| `clone()` | mặc định shallow copy, khó dùng với field `final` |
| `finalize()` | không biết khi nào chạy, có thể không bao giờ chạy, làm chậm GC |
| Java serialization | dễ bị tấn công, format gắn chặt cấu trúc class |

**3 ý phải nói:**

1. `clone()` copy nông: dùng copy constructor.
2. `finalize()` sắp bị xoá: dùng try-with-resources.
3. Java serialization nguy hiểm: dùng JSON.

## 1. `clone()` copy nông nên hai object chung một list

`Order` có field `items` là một `ArrayList`. Gọi `clone()` rồi thêm một món vào bản sao, đơn gốc cũng có món đó, vì `clone()` chỉ chép tham chiếu.

Thay bằng copy constructor hoặc factory như `Order.copyOf(original)`. Object immutable (record, `List.copyOf`) thì dùng chung luôn.

## 2. `finalize()` không bảo đảm file được đóng

`finalize()` chỉ chạy sau khi GC thấy object không còn ai dùng. Lúc đó có thể rất muộn, hoặc JVM tắt trước khi tới lượt. Từ Java 18 method này bị đánh dấu sẽ xoá. File và connection thì mở trong try-with-resources; class tự viết thì cài `AutoCloseable`:

```java
try (var in = Files.newInputStream(path)) {   // đóng ngay khi ra khỏi khối, kể cả khi lỗi
    process(in);
}
```

## 3. Deserialize dữ liệu lạ có thể chạy mã độc

`readObject()` dựng object theo tên class ghi trong chính dữ liệu nhận được. Kẻ tấn công ghép các class có sẵn trong classpath là chạy được code từ xa. Buộc phải dùng thì đặt `ObjectInputFilter` chỉ cho qua những class đã liệt kê.

Format này còn phụ thuộc cấu trúc class: quên khai `serialVersionUID` thì chỉ thêm một method public, đọc dữ liệu cũ đã ném `InvalidClassException`. JSON hoặc Protobuf an toàn hơn.

## Câu hỏi nối tiếp

- **Cache Redis dùng `JdkSerializationRedisSerializer` có sao?** Đổi class là đọc cache cũ dễ lỗi; chuyển sang JSON.
- **Shallow và deep copy khác gì?** Xem [Prototype pattern, shallow copy và deep copy](https://steelreed.com/interview/oop-design/prototype-pattern-shallow-deep-copy/).
- **Bẫy:** `finalize()` khác destructor của C++: không ai bảo đảm nó chạy lúc nào, hay có chạy.
