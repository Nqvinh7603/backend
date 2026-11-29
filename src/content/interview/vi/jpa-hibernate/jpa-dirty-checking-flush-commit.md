---
title: "Dirty checking là gì? Flush khác commit thế nào?"
level: mid
access: free
order: 230
subtopic: persistence-context
tags: [dirty-checking, flush, transaction]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2]
related: [jpa-entity-states-persist-merge, jpa-persistence-context-first-level-cache]
---

## Trả lời ngắn

**Dirty checking**: khi load entity, Hibernate giữ một **snapshot**; lúc flush, nó so từng entity managed với snapshot và **tự sinh UPDATE** cho cái đã đổi, không cần gọi `save()`. **Flush** là đẩy thay đổi đang chờ thành SQL gửi xuống DB, **vẫn trong transaction**; **commit** mới làm thay đổi bền vững và hiện ra cho transaction khác.

## 1. Dirty checking trông thế nào?

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // không gọi save: vẫn UPDATE lúc commit
}
```

## 2. Flush tự xảy ra khi nào?

Với `FlushMode.AUTO` (mặc định):

- **Trước khi commit**.
- **Trước JPQL/native query** có thể đọc bảng đang có thay đổi chờ, để kết quả nhất quán.
- Khi gọi **`em.flush()`**.

## 3. Flush khác commit ra sao?

| Tiêu chí | Flush | Commit |
|---|---|---|
| Gửi SQL xuống DB | Có | Có (flush trước nếu cần) |
| Transaction khác thấy | Không | Có |
| Rollback được | Có, mọi SQL đã gửi bị huỷ | Không |

Lỗi constraint thường nổ **lúc flush** chứ không phải lúc `setXxx`, nên stack trace có thể trỏ chỗ khác. Gọi `flush()` sớm khi cần bắt lỗi đúng chỗ.

## 4. Context lớn làm flush chậm, giảm sao?

Dirty checking so **mọi** entity managed. Cách giảm:

- **`@Transactional(readOnly = true)`**: Spring đặt session `FlushMode.MANUAL` và read-only, không giữ snapshot, không flush.
- **`@Immutable`** trên entity: không bao giờ sinh UPDATE (bảng tra cứu, view), ở mọi transaction.
- **Projection DTO** cho màn hình chỉ đọc, không đưa entity vào context.

## Tóm tắt

- Entity managed bị sửa thì tự UPDATE lúc flush.
- Flush gửi SQL nhưng chưa commit.
- Flush tự chạy trước commit và trước query liên quan.
- Đọc nhiều: `readOnly`, `@Immutable`, projection.

## Câu hỏi nối tiếp

- **Log có UPDATE dù không gọi save?** Code đã sửa nhầm entity managed, ví dụ để format dữ liệu hiển thị.
- **`readOnly` khác `@Immutable`?** `readOnly` là gợi ý cho transaction và flush (có thể route sang replica); `@Immutable` là ràng buộc ở mapping.
- **Sửa entity detached có UPDATE không?** Không, phải `merge()` hoặc load lại trong transaction.
- **Bẫy:** "`flush()` là commit." Flush chưa hề làm dữ liệu hiện ra cho transaction khác.
