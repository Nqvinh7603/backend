---
title: "Dirty checking là gì? Flush khác commit thế nào?"
level: mid
access: free
order: 230
subtopic: persistence-context
tags: [dirty-checking, flush, transaction]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2]
related: [jpa-entity-states-persist-merge, jpa-persistence-context-first-level-cache]
quiz:
  question: "Trong method `@Transactional`, bạn `findById` một `User`, gọi `setName(...)` và không gọi `save()`. Khi transaction commit thì sao?"
  options:
    - "Hibernate tự sinh UPDATE lúc flush vì entity đang managed"
    - "Không có gì xảy ra, thiếu `save()` nên thay đổi bị bỏ"
    - "Lỗi vì sửa entity mà chưa gọi `merge()`"
    - "UPDATE đã chạy ngay lúc gọi setter, trước cả commit"
  answer: 0
  why: "Entity managed được so với snapshot lúc flush (trước commit) và Hibernate tự sinh UPDATE. Setter chỉ đổi object trong bộ nhớ; SQL đi xuống lúc flush, không phải lúc set."
---

## Trả lời ngắn

**Dirty checking**: Hibernate giữ **snapshot** lúc load, khi flush thì so entity managed với snapshot và **tự sinh UPDATE**, không cần `save()`. **Flush** gửi SQL xuống DB nhưng **vẫn trong transaction**; **commit** mới làm thay đổi bền vững và hiện ra cho transaction khác.

```mermaid
flowchart TD
  L["load entity<br/>lưu snapshot"] --> M["setter đổi field"]
  M --> F["flush: so với snapshot"]
  F --> U["gửi UPDATE<br/>tx khác chưa thấy"]
  U --> C["commit: bền vững<br/>tx khác thấy"]
```

**3 ý phải nói:**

1. Entity **managed** bị sửa thì **tự UPDATE lúc flush**; entity detached thì không, phải `merge()`.
2. **Flush ≠ commit**: flush gửi SQL nhưng vẫn **rollback được**; flush tự chạy **trước commit** và **trước query** liên quan.
3. Context lớn làm flush chậm: đọc nhiều thì dùng **`readOnly`**, `@Immutable` hoặc **projection**.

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

## Câu hỏi nối tiếp

- **Log có UPDATE dù không gọi save?** Code đã sửa nhầm entity managed, ví dụ để format dữ liệu hiển thị.
- **`readOnly` khác `@Immutable`?** `readOnly` là gợi ý cho transaction và flush (có thể route sang replica); `@Immutable` là ràng buộc ở mapping.
- **Sửa entity detached có UPDATE không?** Không, phải `merge()` hoặc load lại trong transaction.
- **Bẫy:** "`flush()` là commit." Flush chưa hề làm dữ liệu hiện ra cho transaction khác.
