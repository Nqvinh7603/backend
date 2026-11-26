---
title: "Dirty checking là gì? Flush khác commit thế nào?"
level: mid
access: free
order: 50
tags: [dirty-checking, flush, transaction]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2]
related: [jpa-entity-states-persist-merge, jpa-persistence-context-first-level-cache]
---

## Trả lời ngắn

Dirty checking: khi load entity, Hibernate lưu một snapshot; lúc flush, nó so từng entity managed với snapshot và tự sinh UPDATE cho cái đã đổi. Vì thế sửa entity managed trong transaction mà không gọi `save()` vẫn có UPDATE. Flush là đẩy các thay đổi đang chờ thành câu SQL gửi xuống DB, nhưng vẫn trong transaction; commit mới làm thay đổi bền vững và hiện ra cho transaction khác.

## Giải thích sâu

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // không gọi save, vẫn UPDATE lúc commit
}
```

Flush tự động xảy ra (mặc định `FlushMode.AUTO`):

- Trước khi commit.
- Trước một JPQL/native query có thể đọc bảng đang có thay đổi chờ, để kết quả nhất quán.
- Khi gọi `em.flush()` thủ công.

Flush xong mà rollback thì mọi SQL đã gửi đều bị huỷ. Lỗi constraint thường xuất hiện lúc flush chứ không phải lúc `setXxx`, nên stack trace có thể trỏ tới chỗ khác; gọi `flush()` sớm khi cần bắt lỗi đúng chỗ.

Chi phí: dirty checking so mọi entity managed, nên context chứa hàng nghìn entity làm flush chậm. Cách giảm:

- `@Transactional(readOnly = true)`: Spring đặt Hibernate session `FlushMode.MANUAL` và read-only, bỏ snapshot, không flush.
- `@Immutable` trên entity: Hibernate không bao giờ sinh UPDATE cho entity đó (bảng tra cứu, view), áp dụng ở mọi transaction.
- Projection/DTO cho màn hình chỉ đọc, không đưa entity vào context.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao log có UPDATE dù không gọi save? Do sửa nhầm entity managed (ví dụ để format dữ liệu hiển thị).
- Ý Senior: phân biệt `readOnly` (gợi ý cho transaction/flush, có thể route sang replica) với `@Immutable` (ràng buộc ở mapping).
- **Hiểu lầm thường gặp:** `flush()` là commit. Flush chưa hề làm dữ liệu hiện ra cho transaction khác.
