---
title: "Persistence context và first-level cache của JPA là gì? Khác second-level cache thế nào?"
level: junior
access: pro
order: 210
subtopic: persistence-context
tags: [persistence-context, cache, entitymanager]
posts: [jpa-persistence-context-va-n-plus-1]
related: [jpa-entity-states-persist-merge, jpa-dirty-checking-flush-commit]
quiz:
  question: "Trong một transaction, gọi `em.find(User.class, 1L)` hai lần. Có bao nhiêu câu SELECT, và hai kết quả quan hệ thế nào?"
  options:
    - "Một SELECT, cả hai lần trả cùng một object (`==` là true)"
    - "Hai SELECT, trả hai object khác nhau"
    - "Một SELECT, nhưng trả hai bản copy khác nhau"
    - "Không SELECT nào nếu chưa bật second-level cache"
  answer: 0
  why: "Persistence context là first-level cache luôn bật: lần `find` thứ hai theo id lấy từ context và trả đúng object cũ. Việc này không cần second-level cache."
---

## Trả lời ngắn

**Persistence context** là tập entity mà một `EntityManager` đang quản lý, sống theo **một transaction**. Nó là **first-level cache**: `find` cùng id hai lần chỉ chạy một SELECT và trả **cùng một object**. **Second-level cache** dùng chung giữa các transaction, phải bật riêng.

```mermaid
sequenceDiagram
  participant A as Code
  participant P as Persistence context
  participant D as DB
  A->>P: find User 1
  P->>D: SELECT
  A->>P: find User 1 lần nữa
  P-->>A: cùng object, không SELECT
```

**3 ý phải nói:**

1. First-level cache **luôn bật**, mất khi **transaction kết thúc**; chỉ `find`/`getReference` theo id đọc cache, **JPQL vẫn chạy SQL**.
2. `EntityManager` **không thread-safe**, nhưng Spring inject **proxy** gắn theo transaction nên dùng an toàn trong singleton.
3. **Second-level cache** dùng chung cả `SessionFactory`, phải cấu hình, dễ **dữ liệu cũ** khi có đường ghi khác.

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

## Câu hỏi nối tiếp

- **Xử lý 1 triệu entity trong một context?** Context phình to; `flush()` + `clear()` theo lô.
- **Cache ở đâu dễ kiểm soát hơn 2LC?** Ở tầng service: Redis, `@Cacheable` trên DTO.
- **Có query cache không?** Có, tuỳ chọn trong 2LC, nhưng bị xoá mỗi khi bảng liên quan thay đổi.
- **Bẫy:** "First-level cache làm request sau nhanh hơn." Nó mất khi transaction kết thúc.
