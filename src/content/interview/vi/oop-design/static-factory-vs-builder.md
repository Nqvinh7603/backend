---
title: "Khi nào dùng static factory method, khi nào dùng Builder thay cho constructor?"
level: mid
access: free
order: 150
tags: [creational-pattern, builder, static-factory]
posts: [tao-object-static-factory-builder-singleton]
related: [singleton-pattern-java-spring, factory-method-vs-abstract-factory, java-clone-finalize-serialization]
---

## Trả lời ngắn

Static factory method (`Money.of(...)`, `List.of(...)`) thay constructor khi cần tên có nghĩa, muốn trả về object có sẵn (cache) hoặc trả về subtype ẩn. Builder dùng khi object có nhiều tham số, đặc biệt nhiều tham số tuỳ chọn: tránh telescoping constructor khó đọc và tránh kiểu JavaBeans (setter) làm object ở trạng thái dở dang và không bất biến được.

## Giải thích sâu

### Static factory method
Lợi: có tên (`Duration.ofSeconds` vs `ofMillis` — hai constructor cùng kiểu `long` không phân biệt được); không bắt buộc tạo object mới (`Boolean.valueOf`, `Integer.valueOf` cache -128..127); trả về subtype (`EnumSet.of` trả `RegularEnumSet` hoặc `JumboEnumSet` tuỳ kích thước); kiểm tra/chuẩn hoá trước khi tạo.
Nhược: class chỉ có constructor `private` thì không kế thừa được (thường là điều tốt); khó tìm hơn trong Javadoc — dùng quy ước `of`, `from`, `valueOf`, `create`, `newInstance`.

### Builder
```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();               // validate invariant tại đây, object bất biến
```

| Cách | Đọc dễ | Bất biến | An toàn |
|---|---|---|---|
| Telescoping constructor | Kém (`new X(a, null, 0, true)`) | Có | Dễ đảo nhầm tham số cùng kiểu |
| JavaBeans setter | Tốt | Không | Object dở dang giữa các setter |
| Builder | Tốt | Có | Validate tập trung trong `build()` |

Lombok `@Builder` tiện nhưng cần nhớ: bỏ qua giá trị mặc định nếu thiếu `@Builder.Default`, và không tự validate. Với ≤ 3 tham số bắt buộc, `record` + constructor compact là đủ.

### Tránh tạo object không cần thiết
Dùng lại object bất biến (`Pattern` compile một lần làm `static final`, tránh autoboxing trong vòng lặp nóng). Nhưng đừng tự viết object pool cho object nhẹ: GC thế hệ trẻ hiện đại cấp phát/thu hồi rất rẻ, pool làm code phức tạp, dễ rò và tranh chấp. Pool chỉ đáng với tài nguyên đắt thật sự: connection DB (HikariCP), thread.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hay hỏi tiếp: Builder có thread-safe không? Bản thân builder thì không cần; object nó tạo ra nên bất biến.
- Step builder ép thứ tự tham số bắt buộc lúc compile khi số tham số bắt buộc lớn.
- Senior: dẫn Effective Java Item 1, 2, 6 và ví dụ JDK thực tế.
- **Hiểu lầm thường gặp:** "Static factory method là Factory Method pattern". Không: Factory Method dựa trên kế thừa/override, static factory chỉ là method static tạo object.
