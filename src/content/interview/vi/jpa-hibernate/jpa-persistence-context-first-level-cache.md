---
title: "Persistence context và first-level cache của JPA là gì? Khác second-level cache thế nào?"
level: junior
access: pro
order: 210
subtopic: persistence-context
tags: [persistence-context, cache, entitymanager]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-entity-states-persist-merge, jpa-dirty-checking-flush-commit]
---

## Trả lời ngắn

**Persistence context** là tập entity mà một `EntityManager` đang quản lý, thường sống đúng bằng **một transaction**. Nó đóng vai **first-level cache**: trong cùng context, `find` cùng id hai lần chỉ chạy một SELECT và trả **cùng một object** (identity map). **Second-level cache** dùng chung giữa các transaction, phải bật riêng và có bài toán làm mới dữ liệu (invalidation).

## 1. First-level cache có đặc điểm gì?

- **Luôn bật**, không tắt được, phạm vi một context.
- **Đảm bảo identity**: `em.find(User.class, 1) == em.find(User.class, 1)`.
- **Nền của dirty checking**: giữ snapshot lúc load để so khi flush.
- **Chỉ `find`/`getReference` theo id** đọc cache trước; JPQL vẫn chạy SQL xuống DB.

```java
User a = em.find(User.class, 1L);   // SELECT
User b = em.find(User.class, 1L);   // không SELECT
a == b;                              // true
```

## 2. `EntityManager` không thread-safe, inject vào singleton sao được?

| Đối tượng | Thread-safe | Vòng đời |
|---|---|---|
| `EntityManagerFactory` | Có | Một cho cả app, tạo nặng |
| `EntityManager` | Không | Theo transaction |

Spring inject một **proxy dùng chung**. Mỗi lần gọi, proxy tìm `EntityManager` thật gắn với transaction của thread hiện tại (qua `TransactionSynchronizationManager`).

## 3. Second-level cache khác gì?

| Tiêu chí | First-level | Second-level |
|---|---|---|
| Phạm vi | Một `EntityManager` | Cả `SessionFactory` |
| Bật | Luôn có | Phải cấu hình (Ehcache, Caffeine, Infinispan qua JCache) |
| Rủi ro | Context phình to | Dữ liệu cũ khi có đường ghi khác |

Hợp khi dữ liệu **đọc rất nhiều, ít đổi** (danh mục, cấu hình) và **chỉ ghi qua Hibernate**. Nhiều service hoặc SQL thuần cùng ghi thì cache sẽ cũ; nhiều instance thì cần cache phân tán hoặc chấp nhận TTL.

## Tóm tắt

- Persistence context = first-level cache, sống theo transaction.
- Cùng id trong một context: cùng object, một SELECT.
- `EntityManager` qua proxy của Spring nên an toàn trong singleton.
- Second-level cache dùng chung, phải bật, dễ cũ.

## Câu hỏi nối tiếp

- **Xử lý 1 triệu entity trong một context?** Context phình to; `flush()` + `clear()` theo lô.
- **Cache ở đâu dễ kiểm soát hơn 2LC?** Ở tầng service: Redis, `@Cacheable` trên DTO.
- **Có query cache không?** Có, tuỳ chọn trong 2LC, nhưng bị xoá mỗi khi bảng liên quan thay đổi.
- **Bẫy:** "First-level cache làm request sau nhanh hơn." Nó mất khi transaction kết thúc.
