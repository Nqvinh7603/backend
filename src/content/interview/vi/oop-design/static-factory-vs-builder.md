---
title: "Khi nào dùng static factory method, khi nào dùng Builder thay cho constructor?"
level: mid
access: free
order: 340
subtopic: creational-patterns
tags: [creational-pattern, builder, static-factory]
posts: [tao-object-static-factory-builder-singleton]
related: [singleton-pattern-java-spring, factory-method-vs-abstract-factory, java-clone-finalize-serialization]
quiz:
  question: "Constructor `Pizza(size, cheese, ham, olive, sauce, crust)` có 4 tham số tuỳ chọn. Cách tạo object nào page khuyên?"
  options:
    - "Builder, validate trong `build()` rồi trả object bất biến"
    - "Nhiều constructor nạp chồng, mỗi cái thêm một tham số"
    - "Constructor rỗng rồi gọi setter cho từng field"
    - "Pool sẵn các `Pizza` để tái sử dụng cho nhanh"
  answer: 0
  why: "Builder hợp với nhiều tham số tuỳ chọn và cho object bất biến đã validate. Telescoping constructor khó đọc, còn setter kiểu JavaBeans để lộ object dở dang."
---

## Trả lời ngắn

**Static factory method** (`Money.of(...)`, `List.of(...)`) thay constructor khi cần **tên có nghĩa**, **trả object có sẵn** hoặc **subtype ẩn**. **Builder** dùng khi có **nhiều tham số, nhất là tham số tuỳ chọn**.

```mermaid
flowchart TD
  Q["Cần tạo object"] --> P["Nhiều tham số<br/>tuỳ chọn?"]
  P -->|"Có"| B["Builder, validate trong build"]
  P -->|"Không"| N["Cần tên, cache,<br/>subtype ẩn?"]
  N -->|"Có"| F["Static factory"]
  N -->|"Không"| C["Constructor"]
```

**3 ý phải nói:**

1. **Static factory**: **tên có nghĩa**, trả object **cache**, trả **subtype ẩn**.
2. **Builder**: object **bất biến**, validate trong `build()`; tránh **telescoping constructor** và setter kiểu JavaBeans (object dở dang).
3. **Không tự pool object nhẹ**; chỉ pool tài nguyên đắt.

## 1. Static factory hơn constructor ở đâu?

- **Có tên**: `Duration.ofSeconds` vs `ofMillis`; hai constructor cùng kiểu `long` không phân biệt được.
- **Không bắt buộc tạo object mới**: `Boolean.valueOf`, `Integer.valueOf` cache -128..127.
- **Trả subtype**: `EnumSet.of` trả `RegularEnumSet` hoặc `JumboEnumSet` tuỳ kích thước.
- **Kiểm tra/chuẩn hoá** trước khi tạo.

Nhược: class chỉ có constructor `private` thì không kế thừa được (thường là điều tốt); khó tìm trong Javadoc, nên dùng quy ước `of`, `from`, `valueOf`, `create`, `newInstance`.

## 2. Builder trông thế nào?

```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();               // validate invariant tại đây, object bất biến
```

## 3. So với các cách khác?

| Cách | Dễ đọc | Bất biến | An toàn |
|---|---|---|---|
| Telescoping constructor | kém (`new X(a, null, 0, true)`) | Có | dễ đảo nhầm tham số cùng kiểu |
| JavaBeans setter | tốt | Không | object dở dang giữa các setter |
| Builder | tốt | Có | validate tập trung trong `build()` |

- **Lombok `@Builder`**: tiện, nhưng bỏ qua giá trị mặc định nếu thiếu `@Builder.Default`, và không tự validate.
- **≤ 3 tham số bắt buộc**: `record` + compact constructor là đủ.

## 4. Có nên tự viết object pool để tránh tạo object?

Thường **không**.
- **Dùng lại object bất biến** thì có: `Pattern` compile một lần làm `static final`, tránh autoboxing trong vòng lặp nóng.
- **Object nhẹ**: GC thế hệ trẻ hiện đại cấp phát/thu hồi rất rẻ; pool làm code phức tạp, dễ rò và tranh chấp.
- **Pool chỉ đáng** với tài nguyên đắt thật sự: connection DB (HikariCP), thread.

## Câu hỏi nối tiếp

- **Dùng Builder là object bất biến?** Không tự động: builder chỉ là cách lắp ráp và bản thân nó mutable. Object bất biến khi class của nó có field `final`, không setter, copy phòng thủ các collection. Builder hay đi cùng class bất biến vì class đó không có setter để gán dần.
- **Builder có thread-safe không?** Bản thân builder không cần (dùng cục bộ trong một method); object nó tạo ra nên bất biến.
- **Ép thứ tự tham số bắt buộc?** Step builder kiểm tra lúc compile khi có nhiều tham số bắt buộc.
- **Nguồn tham khảo?** Effective Java Item 1, 2, 6.
- **Bẫy:** "Static factory method là Factory Method pattern." Factory Method dựa trên kế thừa/override; static factory chỉ là method static tạo object.
