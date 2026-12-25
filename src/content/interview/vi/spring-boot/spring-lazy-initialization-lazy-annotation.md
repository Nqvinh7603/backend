---
title: "@Lazy làm gì? Khi nào nên dùng lazy initialization?"
level: junior
access: pro
order: 150
subtopic: ioc-beans
tags: [lazy, bean-initialization, startup]
posts: [ioc-va-dependency-injection]
related: [beanfactory-vs-applicationcontext, spring-constructor-injection-circular-dependency]
quiz:
  question: "`ReportExporter` có `@Lazy` trên class. `OrderService` (singleton thường) nhận nó qua constructor, không có `@Lazy` ở tham số. `ReportExporter` được tạo lúc nào?"
  options:
    - "Khi method đầu tiên của nó được gọi"
    - "Không bao giờ, cho tới khi gọi `getBean()`"
    - "Lúc khởi động, vì `OrderService` cần nó để được tạo"
    - "Lỗi khởi động vì bean eager không được inject bean lazy"
  answer: 2
  why: "`@Lazy` trên class chỉ hoãn tới khi có ai cần bean. `OrderService` là singleton eager và cần bean thật ngay lúc khởi động, nên `ReportExporter` cũng được tạo luôn."
  wrong:
    - "Muốn vậy phải đặt `@Lazy` ở chỗ inject, khi đó Spring đưa vào một proxy và tạo bean thật khi gọi method."
    - "Bean lazy được tạo khi có bất kỳ ai cần nó, và inject qua constructor cũng là cần."
    - "Inject bean lazy vào bean eager là hợp lệ; chỉ là nó mất tác dụng tạo muộn."
---

## Trả lời ngắn

Mặc định singleton được tạo **lúc khởi động**. `@Lazy` hoãn tới **lần đầu được dùng**. Khởi động nhanh hơn, nhưng lỗi cấu hình lộ muộn và request đầu chậm.

| | Eager (mặc định) | Lazy |
|---|---|---|
| Tạo bean | Lúc khởi động | Lần dùng đầu tiên |
| Lỗi cấu hình | Lộ khi start | Lộ khi có request |
| Thời gian start | Lâu hơn | Nhanh hơn |

**3 ý phải nói:**

1. `@Lazy` hoãn tạo bean tới lần dùng đầu.
2. Đổi lại: lỗi lộ muộn, request đầu chậm.
3. Prod giữ eager; lazy hợp dev, test.

## 1. Dùng thế nào?

```java
@Service @Lazy
class ReportExporter { }             // chỉ tạo khi có ai cần

@Service
class OrderService {
    OrderService(@Lazy ReportExporter exporter) { }   // inject một proxy
}
```

Đặt `@Lazy` ở chỗ inject thì Spring đưa vào một **proxy**; bean thật được tạo khi gọi method đầu tiên.

## 2. Bật lazy cho cả app được không?

Được, bằng `spring.main.lazy-initialization=true`. Start nhanh hơn, hợp máy dev. Trên prod thì rủi ro: app báo đã chạy nhưng bean hỏng chỉ lộ khi có request.

## Câu hỏi nối tiếp

- **`@Lazy` gỡ được circular dependency không?** Được, nhờ proxy, nhưng nên sửa thiết kế trước.
- **Bean prototype có cần `@Lazy` không?** Không; nó vốn chỉ được tạo khi có ai lấy.
- **Bẫy:** "Đặt `@Lazy` trên class là chắc chắn tạo muộn." Một bean eager inject nó mà không có `@Lazy` ở chỗ inject vẫn kéo nó dậy lúc khởi động.
