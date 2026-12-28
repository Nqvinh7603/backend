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

Dirty checking: lúc flush, Hibernate so entity với bản chụp khi load rồi tự sinh `UPDATE`. Flush gửi SQL trong transaction, commit mới chốt.

```mermaid
flowchart TD
  L["load: chụp ảnh entity"] --> M["setter đổi field"]
  M --> F["flush: so với ảnh<br/>gửi UPDATE"]
  F --> C["commit: chốt<br/>tx khác mới thấy"]
```

**3 ý phải nói:**

1. Entity đang được quản lý thì sửa là tự UPDATE.
2. Flush xong vẫn rollback được, commit rồi thì không.
3. Chỉ đọc thì dùng `readOnly` cho nhẹ.

## 1. Hibernate tự sinh `UPDATE` dù không gọi `save()`

Bật log SQL rồi gọi `rename`, bạn thấy một câu `SELECT`, sau đó là một câu `UPDATE`. Lúc `findById` chạy, Hibernate giữ thêm một bản chụp các giá trị vừa đọc. `setName` chỉ đổi object trong bộ nhớ. Tới lúc flush, Hibernate so hai bên, thấy `name` khác thì sinh `UPDATE`.

```java
@Transactional
public void rename(Long id, String name) {
    User u = repo.findById(id).orElseThrow();
    u.setName(name);   // không gọi save: vẫn UPDATE lúc commit
}
```

## 2. Flush gửi SQL, commit mới lưu hẳn

Flush đưa SQL xuống database nhưng transaction còn mở. Request khác đọc user đó vẫn thấy tên cũ, và nếu code phía sau ném exception thì tất cả được rollback. Commit xong thì người khác mới thấy tên mới, và không rollback được nữa.

Bình thường bạn không cần gọi `flush()`. Hibernate tự flush trước commit, và trước một query đọc bảng đang có thay đổi, để kết quả không bị cũ. Vì vậy lỗi trùng unique hay hiện ra ở dòng query hoặc cuối method, cách xa dòng setter gây ra nó.

## 3. Bỏ dirty checking bằng `readOnly` khi chỉ đọc

Trang chỉ hiển thị mà load 1.000 entity là Hibernate giữ thêm 1.000 bản chụp rồi so lại từng cái. Đặt `@Transactional(readOnly = true)` để bỏ cả hai việc đó. Chỉ cần vài cột thì trả DTO projection còn nhẹ hơn. Bảng tra cứu không bao giờ sửa thì gắn `@Immutable` lên entity.

## Câu hỏi nối tiếp

- **Sửa entity detached có UPDATE không?** Không, phải `merge()` hoặc load lại trong transaction.
- **Gọi `flush()` rồi thì dữ liệu an toàn chưa?** Chưa, transaction rollback là mất hết.
- **Bẫy:** Gọi `u.setName(u.getName().toUpperCase())` chỉ để hiển thị, ngay trong transaction. Tên viết hoa sẽ được ghi thẳng vào database.
