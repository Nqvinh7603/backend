---
title: "LazyInitializationException xảy ra khi nào? Open-session-in-view là gì và vì sao nên tắt?"
level: mid
access: pro
order: 530
subtopic: queries-performance
tags: [lazy-loading, osiv, spring-boot]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2, loi-thuong-gap-spring-boot-va-cach-debug]
related: [jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, jpa-entity-vs-dto-api-response]
quiz:
  question: "Tắt OSIV xong, API trả `Order` gặp `LazyInitializationException` ở `items`. Cách sửa đúng là gì?"
  options:
    - "Load đủ `items` trong service bằng `JOIN FETCH` rồi map sang DTO"
    - "Đổi `items` sang `FetchType.EAGER`"
    - "Bật `hibernate.enable_lazy_load_no_trans`"
    - "Bật lại `spring.jpa.open-in-view` cho endpoint đó"
  answer: 0
  why: "Sửa đúng là nạp đủ dữ liệu trong transaction. EAGER gây N+1 ở mọi chỗ, còn `enable_lazy_load_no_trans` và OSIV chỉ che lỗi bằng query ẩn ngoài transaction."
  wrong:
    - "EAGER nạp `items` ở mọi nơi dùng `Order`, kể cả chỗ không cần, và vẫn sinh N+1 khi query danh sách."
    - "Cờ này mở session mới cho mỗi lần chạm lazy, tức là giấu lỗi bằng các query ẩn chạy ngoài transaction."
    - "`open-in-view` là cấu hình chung cho cả app, không bật riêng cho từng endpoint, và nó đưa N+1 ngầm quay lại."
---

## Trả lời ngắn

Lỗi xảy ra khi code chạm quan hệ LAZY sau khi session đã đóng, thường lúc Jackson tạo JSON. OSIV giữ session mở để giấu lỗi, đổi lại là N+1 ngầm, nên tắt.

```mermaid
flowchart TD
  S["service mở transaction"] --> Q{"Đã nạp đủ dữ liệu?"}
  Q -->|"có: JOIN FETCH, DTO"| OK["trả JSON an toàn"]
  Q -->|"không"| J["Jackson chạm LAZY<br/>khi phiên đã đóng"]
  J --> E["LazyInitializationException"]
```

**3 ý phải nói:**

1. Sửa đúng: nạp đủ dữ liệu trong transaction.
2. Tắt OSIV: `spring.jpa.open-in-view=false`.
3. Đổi sang EAGER là sửa sai.

## 1. Truy cập quan hệ LAZY sau khi session đóng

Log báo `LazyInitializationException` ở `Order.items`, stack trace lại nằm trong controller hoặc Jackson. Service đã return từ trước:

```java
@Transactional
public Order find(Long id) { return repo.findById(id).orElseThrow(); }   // session đóng khi return

order.getItems().size();   // ở controller: LazyInitializationException
```

`findById` chỉ đọc bảng đơn, còn `items` để đó chờ ai hỏi mới tải. Tới lúc controller hỏi thì session đã đóng cùng transaction, không đọc DB được nữa.

## 2. Nạp `items` trong transaction bằng `JOIN FETCH`

Viết query có `JOIN FETCH o.items` hoặc gắn `@EntityGraph`, rồi map sang DTO ngay trong method `@Transactional`. Controller nhận một `record` đầy đủ, chẳng còn gì để tải thêm. API chỉ đọc thì query thẳng ra DTO còn gọn hơn.

Chuyển `items` sang EAGER cũng làm lỗi biến mất, nhưng từ đó mọi chỗ đọc `Order` đều phải tải `items`, và query danh sách thành N+1.

## 3. OSIV giấu lỗi và giữ connection quá lâu

Spring Boot bật open-session-in-view mặc định và có in một dòng cảnh báo lúc khởi động. Khi nó bật, session sống tới hết request, Jackson chạm LAZY là thêm SELECT mà đọc service không thấy.

Request còn giữ luôn connection từ câu SQL đầu tiên tới khi trả xong response. HikariCP mặc định có 10 connection, nên 10 request chậm là đủ để request thứ 11 phải chờ.

## Câu hỏi nối tiếp

- **Tắt OSIV ở dự án cũ thế nào?** Tắt ở môi trường test trước cho lỗi lộ ra, sửa từng endpoint, thêm test đếm query rồi mới tắt trên prod.
- **`enable_lazy_load_no_trans` thì sao?** Mỗi lần chạm LAZY nó mở một session tạm, lấy thêm connection. Nên tránh.
- **Bẫy:** Bật lại OSIV thì hết exception, nhưng N+1 quay lại và lần này không có gì báo cho bạn biết.
