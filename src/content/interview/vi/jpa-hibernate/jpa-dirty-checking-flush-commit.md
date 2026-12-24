---
title: "Dirty checking là gì? Flush khác commit thế nào?"
level: mid
access: pro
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
  wrong:
    - "Entity lấy từ `findById` trong transaction đã là managed, nên thay đổi được tự phát hiện, không cần `save()`."
    - "`merge()` dành cho entity detached. Entity này đang managed nên sửa trực tiếp là hợp lệ."
    - "Setter chỉ đổi object trong bộ nhớ; SQL chỉ được gửi lúc flush, thường là ngay trước commit."
---

## Trả lời ngắn

**Dirty checking**: Hibernate chụp entity lúc load, khi flush thì so và **tự sinh UPDATE**. **Flush** gửi SQL nhưng vẫn trong transaction; **commit** mới chốt.

```mermaid
flowchart TD
  L["load: chụp ảnh entity"] --> M["setter đổi field"]
  M --> F["flush: so với ảnh<br/>gửi UPDATE"]
  F --> C["commit: chốt<br/>tx khác mới thấy"]
```

**3 ý phải nói:**

1. Entity đang được quản lý thì sửa là tự UPDATE.
2. Flush khác commit: flush xong vẫn rollback được.
3. Chỉ đọc thì dùng `readOnly` cho nhẹ.

## 1. Dirty checking trông thế nào?

Giống giáo viên chụp bài làm lúc phát đề, lúc thu bài so lại để biết chỗ nào sửa.

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // không gọi save: vẫn UPDATE lúc commit
}
```

## 2. Flush khác commit ra sao?

| | Flush | Commit |
|---|---|---|
| Gửi SQL xuống DB | Có | Có |
| Transaction khác thấy | Không | Có |
| Còn rollback được | Có | Không |

Flush tự chạy **trước commit** và **trước query** đọc bảng đang có thay đổi. Lỗi constraint thường nổ lúc flush, không phải lúc gọi setter.

## 3. Đọc nhiều thì làm nhẹ thế nào?

- `@Transactional(readOnly = true)`: không chụp ảnh, không flush.
- `@Immutable` trên entity chỉ đọc (bảng tra cứu).
- Trả DTO projection thay vì entity.

## Câu hỏi nối tiếp

- **Log có UPDATE dù không gọi save?** Code đã sửa nhầm entity, ví dụ để format dữ liệu hiển thị.
- **Sửa entity detached có UPDATE không?** Không, phải `merge()` hoặc load lại trong transaction.
- **Bẫy:** "`flush()` là commit." Flush chưa làm dữ liệu hiện ra cho transaction khác.
