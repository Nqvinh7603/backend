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
  question: "Constructor `Pizza(size, cheese, ham, olive, sauce, crust)` có 4 tham số tuỳ chọn. Cách tạo object nào hợp nhất?"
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

Dùng static factory (`Money.of(...)`, `List.of(...)`) khi cần cái tên có nghĩa hoặc muốn trả object có sẵn. Dùng Builder khi có nhiều tham số tuỳ chọn. Còn lại thì constructor là đủ.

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

## 1. Static factory có tên nên đọc ra được đơn vị

`new Timeout(30)` là giây hay mili giây? Lời gọi không nói, mà Java cũng không cho viết hai constructor cùng nhận một `long`. `Duration.ofSeconds(30)` và `Duration.ofMillis(30)` thì đọc là hiểu.

Static factory còn trả lại được object có sẵn: `Integer.valueOf` dùng cache cho -128..127. Nó cũng chọn được class con: `EnumSet.of` dùng class khác khi enum quá 64 hằng.

## 2. Builder khi object có nhiều tham số tuỳ chọn

Bốn tham số tuỳ chọn cho 16 tổ hợp, không ai viết đủ constructor cho chừng đó, và lời gọi kiểu `new X(a, null, 0, true)` rất dễ đảo nhầm chỗ. Constructor rỗng kèm setter dễ đọc hơn, nhưng object dở dang giữa các setter và không immutable được. Builder tránh được cả hai:

```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();   // từ đây object bất biến
```

Khi tự viết Builder, kiểm tra trong `build()`, vì lúc đó mới có đủ field để so với nhau. Cái giá là thêm một class bảo trì.

## 3. Object nhỏ không cần pool, connection thì cần

JVM cấp phát object nhỏ rất rẻ. Tự pool thì phải trả lại và dọn state cũ, quên là rò. Chỉ nên pool thứ đắt thật như connection DB hay thread. Object immutable thì cứ dùng chung, ví dụ một `Pattern` để `static final`.

## Câu hỏi nối tiếp

- **Lombok `@Builder` có gì phải để ý?** Nó bỏ qua giá trị mặc định của field nếu thiếu `@Builder.Default`, và không tự validate.
- **Ít tham số thì sao?** `record` với compact constructor là đủ, kiểm tra đặt ngay trong đó.
- **Bẫy:** Gọi `List.of` là Factory Method pattern. Pattern đó để lớp con override method tạo object, còn `List.of` chỉ là method static.
