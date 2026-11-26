---
title: "LazyInitializationException xảy ra khi nào? Open-session-in-view là gì và vì sao nên tắt?"
level: mid
access: free
order: 130
tags: [lazy-loading, osiv, spring-boot]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2, loi-thuong-gap-spring-boot-va-cach-debug]
related: [jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, jpa-entity-vs-dto-api-response]
---

## Trả lời ngắn

`LazyInitializationException` xảy ra khi code truy cập một quan hệ LAZY chưa load sau khi persistence context đã đóng, thường là ở controller hoặc lúc Jackson serialize sau khi method `@Transactional` của service trả về. Open-session-in-view (OSIV) giữ `EntityManager` mở suốt request tới khi render xong nên lỗi "biến mất", nhưng đổi lại là N+1 ẩn và giữ connection lâu. Spring Boot bật OSIV mặc định (có cảnh báo); nên tắt bằng `spring.jpa.open-in-view=false`.

## Giải thích sâu

Cách sửa đúng là load đủ dữ liệu trong transaction, theo từng use case:

- `JOIN FETCH` hoặc `@EntityGraph` cho truy vấn cần quan hệ.
- Query thẳng ra DTO/projection.
- Map entity sang DTO ngay trong service (bên trong transaction).
- `@BatchSize`/`default_batch_fetch_size` khi phải duyệt collection của nhiều cha.

Các cách sai: đổi sang EAGER (N+1 khắp nơi), `hibernate.enable_lazy_load_no_trans=true` (mỗi lần lazy load mở một session và connection mới, ngoài transaction), hoặc gọi `Hibernate.initialize` rải rác.

Vì sao OSIV có hại:

- Truy vấn lazy chạy trong view/serializer, ngoài tầm kiểm soát của service, dễ thành N+1 mà không ai thấy.
- Connection có thể bị giữ suốt request, kể cả lúc gọi API ngoài hay render chậm, làm cạn connection pool (HikariCP mặc định 10) dưới tải.
- Lazy load ngoài transaction chạy ở chế độ autocommit, không nhất quán với dữ liệu đã đọc trước đó.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: tắt OSIV ở dự án cũ thế nào? Bật log/test đếm query, sửa từng endpoint bị lỗi, rồi mới tắt.
- Ý Senior: coi tầng service là ranh giới transaction; dữ liệu ra khỏi service phải là DTO đã đầy đủ.
- **Hiểu lầm thường gặp:** bật OSIV là "sửa" được LazyInitializationException. Nó chỉ dời vấn đề thành hiệu năng.
