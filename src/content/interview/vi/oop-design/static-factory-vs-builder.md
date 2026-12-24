---
title: "Khi nào dùng static factory method, khi nào dùng Builder thay cho constructor?"
level: mid
access: pro
order: 340
subtopic: creational-patterns
tags: [creational-pattern, builder, static-factory]
posts: [tao-object-static-factory-builder-singleton]
related: [singleton-pattern-java-spring, factory-method-vs-abstract-factory, java-clone-finalize-serialization]
quiz:
  question: "Constructor `Pizza(size, cheese, ham, olive, sauce, crust)` có 4 tham số tuỳ chọn. Cách tạo object nào page khuyên?"
  options:
    - "Builder, validate trong `build()` rồi trả object immutable"
    - "Nhiều constructor nạp chồng, mỗi cái thêm một tham số"
    - "Constructor rỗng rồi gọi setter cho từng field"
    - "Pool sẵn các `Pizza` để tái sử dụng cho nhanh"
  answer: 0
  why: "Builder hợp với nhiều tham số tuỳ chọn và cho object immutable đã validate. Telescoping constructor khó đọc, còn setter kiểu JavaBeans để lộ object dở dang."
  wrong:
    - "Telescoping constructor: lời gọi thành dãy tham số khó đọc, dễ truyền nhầm vị trí, và không phủ hết mọi tổ hợp."
    - "Setter để object ở trạng thái dở dang giữa các lời gọi và không thể immutable."
    - "Pool giải quyết chi phí tạo object, không giải quyết chuyện nhiều tham số tuỳ chọn. `Pizza` rẻ nên cũng chẳng cần pool."
---

## Trả lời ngắn

**Static factory** (`Money.of(...)`, `List.of(...)`) thay constructor khi cần **tên có nghĩa** hoặc **trả object có sẵn**. **Builder** dùng khi có **nhiều tham số tuỳ chọn**.

```mermaid
flowchart TD
  Q["Cần tạo object"] --> P["Nhiều tham số<br/>tuỳ chọn?"]
  P -->|"Có"| B["Builder, validate trong build"]
  P -->|"Không"| N["Cần tên, cache,<br/>subtype ẩn?"]
  N -->|"Có"| F["Static factory"]
  N -->|"Không"| C["Constructor"]
```

**3 ý phải nói:**

1. Static factory có tên và cache được.
2. Builder cho object immutable đã validate.
3. Không tự pool object nhẹ.

## 1. Static factory hơn constructor ở đâu?

- **Có tên**: `Duration.ofSeconds` và `ofMillis`; hai constructor cùng nhận `long` thì không phân biệt được.
- **Không bắt buộc tạo mới**: `Integer.valueOf` trả object có sẵn trong -128..127.
- **Trả kiểu con ẩn**: `EnumSet.of` chọn implementation theo kích thước.
- **Kiểm tra trước khi tạo**.

## 2. Builder trông thế nào?

Giống gọi pizza qua app: tích từng tuỳ chọn (phô mai, xúc xích, đế mỏng), bấm "đặt" thì app mới kiểm tra và tạo đơn.

```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();   // validate tại đây, object bất biến
```

| Cách | Dễ đọc | Immutable | An toàn |
|---|---|---|---|
| Nhiều constructor nạp chồng | kém: `new X(a, null, 0, true)` | có | dễ đảo nhầm tham số |
| Constructor rỗng + setter | tốt | không | object dở dang giữa các setter |
| Builder | tốt | có | validate tập trung |

## 3. Có nên tự pool object để đỡ tạo mới?

Thường **không**: GC hiện đại cấp phát object nhẹ rất rẻ; pool làm code phức tạp, dễ rò. Chỉ pool tài nguyên đắt thật (connection DB, thread). Dùng lại object immutable thì nên: `Pattern` compile một lần làm `static final`.

## Câu hỏi nối tiếp

- **Lombok `@Builder` có bẫy gì?** Bỏ qua giá trị mặc định nếu thiếu `@Builder.Default`, và không tự validate.
- **Ít tham số thì sao?** `record` với compact constructor là đủ.
- **Bẫy:** "Static factory method là Factory Method pattern." Factory Method dựa trên kế thừa; static factory chỉ là method static tạo object.
