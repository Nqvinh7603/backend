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
  wrong:
    - "Lần `find` thứ hai lấy entity từ persistence context, không xuống DB, và trả lại đúng object cũ."
    - "Persistence context giữ đúng một instance cho mỗi id, nên không có bản copy thứ hai."
    - "Lần `find` đầu vẫn phải SELECT để nạp entity; second-level cache là tuỳ chọn và không liên quan tới việc này."
---

## Trả lời ngắn

**Persistence context** là tập entity một `EntityManager` đang quản lý, sống theo **một transaction**. Nó là **first-level cache**: `find` cùng id hai lần chỉ một SELECT.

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

1. First-level cache luôn bật, mất khi transaction kết thúc.
2. Chỉ `find` theo id đọc cache; JPQL vẫn chạy SQL.
3. Second-level cache dùng chung, phải bật riêng.

## 1. First-level cache hoạt động thế nào?

Giống sổ tay ghi nhớ trong một buổi làm việc: đã tra rồi thì nhìn sổ, hết buổi thì bỏ sổ.

```java
User a = em.find(User.class, 1L);   // SELECT
User b = em.find(User.class, 1L);   // không SELECT
a == b;                              // true
```

Nó cũng là nền của dirty checking: giữ ảnh chụp lúc load để so khi flush. JPQL vẫn chạy SQL, nhưng entity đã có trong context thì trả lại object cũ, không ghi đè bằng dữ liệu mới; cần thì `refresh()`.

## 2. Second-level cache khác gì?

| | First-level | Second-level |
|---|---|---|
| Phạm vi | một transaction | cả ứng dụng |
| Bật | luôn có | phải cấu hình (Ehcache, Caffeine…) |
| Rủi ro | context phình to | dữ liệu cũ nếu có chỗ khác ghi DB |

Chỉ hợp với dữ liệu đọc nhiều, ít đổi, và chỉ ghi qua Hibernate.

## 3. `EntityManager` không thread-safe, inject vào singleton sao được?

Spring inject một **proxy**; mỗi lần gọi, proxy tìm `EntityManager` thật gắn với transaction của thread hiện tại.

## Câu hỏi nối tiếp

- **Xử lý 1 triệu entity trong một context?** Context phình to; `flush()` + `clear()` theo lô.
- **Cache ở đâu dễ kiểm soát hơn?** Ở tầng service: Redis, `@Cacheable` trên DTO.
- **Bẫy:** "First-level cache làm request sau nhanh hơn." Nó mất khi transaction kết thúc.
