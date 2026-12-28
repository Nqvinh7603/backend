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

Persistence context là tập entity một `EntityManager` đang quản lý, thường sống theo một transaction. Nó là first-level cache: `find` cùng id hai lần chỉ một SELECT.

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

## 1. `find` cùng id hai lần chỉ chạy một SELECT

```java
User a = em.find(User.class, 1L);   // SELECT
User b = em.find(User.class, 1L);   // không SELECT
a == b;                              // true
```

Lần đầu Hibernate đọc DB, tạo object rồi cất vào context theo id. Lần sau nó thấy id 1 đã có nên trả lại đúng object đó. Nó còn giữ bản chụp giá trị ban đầu để lúc flush so ra field nào đã đổi (dirty checking).

## 2. JPQL trả object cũ trong persistence context

Giả sử sau lần `find` đầu, một transaction khác đổi tên user 1 và commit. Bạn chạy `select u from User u where u.id = 1`: SQL mang tên mới về, nhưng Hibernate thấy user 1 đã có trong context nên trả object cũ. Cần giá trị mới thì gọi `em.refresh(a)`.

## 3. Second-level cache dùng chung cho cả ứng dụng

Cache này dùng chung cho cả ứng dụng và phải tự cấu hình, ví dụ với Ehcache hay Caffeine. Nó hợp với bảng đọc nhiều, ít đổi. Có script ghi thẳng vào DB thì Hibernate không biết và vẫn trả bản cũ. Thường nên cache DTO ở service bằng `@Cacheable`, dễ kiểm soát hơn.

## 4. Spring inject proxy vì `EntityManager` không thread-safe

`EntityManager` không thread-safe, nên Spring inject một proxy. Mỗi lần gọi, proxy tìm `EntityManager` thật gắn với transaction của thread hiện tại.

## Câu hỏi nối tiếp

- **Xử lý 1 triệu entity trong một transaction thì sao?** Context phình tới khi cạn RAM. Hết mỗi lô thì `flush()` rồi `clear()`.
- **Hai transaction có chung object không?** Không, mỗi bên có context riêng và object riêng cho cùng một id.
- **Bẫy:** Trông vào first-level cache để request sau nhanh hơn là vô ích, vì context của request trước đã bị bỏ.
