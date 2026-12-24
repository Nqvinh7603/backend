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

Lỗi xảy ra khi code chạm quan hệ LAZY **sau khi session với DB đã đóng**, thường lúc Jackson tạo JSON. **OSIV** giữ session mở để giấu lỗi, đổi lại **N+1 ngầm**; nên tắt.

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

## 1. Lỗi xảy ra thế nào?

Giống mượn sách ở thư viện: ra khỏi thư viện rồi mới đòi xem phụ lục thì không còn ai lấy cho.

```java
@Transactional
public Order find(Long id) { return repo.findById(id).orElseThrow(); }   // phiên đóng khi return

order.getItems().size();   // ở controller: LazyInitializationException
```

## 2. Sửa đúng thế nào?

- `JOIN FETCH` hoặc `@EntityGraph` cho truy vấn cần quan hệ.
- Query thẳng ra DTO (projection).
- Map sang DTO ngay trong service, bên trong transaction.

## 3. Vì sao OSIV có hại?

- **N+1 ngầm**: query chạy lúc serialize, không ai thấy trong service.
- **Cạn connection**: giữ connection suốt request; HikariCP mặc định chỉ có 10.
- Spring Boot **bật OSIV mặc định**, nên phải tắt chủ động.

## Câu hỏi nối tiếp

- **Tắt OSIV ở dự án cũ thế nào?** Bật test đếm query, sửa từng endpoint lỗi, rồi mới tắt.
- **`enable_lazy_load_no_trans` thì sao?** Mở connection mới mỗi lần load ngầm; là anti-pattern.
- **Bẫy:** "Bật OSIV là sửa được lỗi này." Nó chỉ biến lỗi thành vấn đề hiệu năng.
