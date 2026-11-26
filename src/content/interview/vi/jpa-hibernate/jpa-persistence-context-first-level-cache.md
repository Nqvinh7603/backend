---
title: "Persistence context và first-level cache của JPA là gì? Khác second-level cache thế nào?"
level: junior
access: pro
order: 30
tags: [persistence-context, cache, entitymanager]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-entity-states-persist-merge, jpa-dirty-checking-flush-commit]
---

## Trả lời ngắn

Persistence context là tập entity mà một `EntityManager` đang quản lý, thường sống bằng đúng một transaction. Nó đóng vai first-level cache: trong cùng context, `find` cùng id hai lần chỉ chạy một câu SELECT và trả về cùng một object (identity map). Second-level cache thì dùng chung giữa các `EntityManager`/transaction, phải bật riêng và có vấn đề invalidation.

## Giải thích sâu

First-level cache:

- Luôn bật, không tắt được, phạm vi một context. Không phải cache hiệu năng giữa request.
- Đảm bảo identity: `em.find(User.class, 1) == em.find(User.class, 1)`.
- Là nền của dirty checking: Hibernate giữ snapshot lúc load để so khi flush.
- JPQL query vẫn chạy SQL xuống DB, chỉ `find`/`getReference` theo id mới đọc từ cache trước.

`EntityManagerFactory` nặng (parse metadata, pool), thread-safe, tạo một lần cho cả app. `EntityManager` thì không thread-safe vì giữ trạng thái context. Spring inject vào singleton một proxy dùng chung; mỗi lần gọi, proxy tìm `EntityManager` thật gắn với transaction của thread hiện tại (qua `TransactionSynchronizationManager`), nên vẫn an toàn.

Second-level cache (Ehcache, Caffeine, Infinispan qua JCache): cache theo id entity ở mức `SessionFactory`, kèm query cache tuỳ chọn. Bật khi dữ liệu đọc rất nhiều, ít đổi (danh mục, cấu hình), và chỉ có một đường ghi qua Hibernate. Không hợp khi nhiều service hoặc SQL thuần cùng ghi bảng, vì cache sẽ cũ; chạy nhiều instance thì cần cache phân tán hoặc chấp nhận TTL.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: xử lý 1 triệu entity trong một context thì sao? Context phình to, phải `flush()` + `clear()` theo lô.
- Ý Senior: thường cache ở tầng service (Redis, `@Cacheable` trên DTO) dễ kiểm soát hơn 2LC.
- **Hiểu lầm thường gặp:** first-level cache giúp request sau nhanh hơn. Nó mất khi transaction kết thúc.
