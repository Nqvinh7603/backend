---
title: "Entity JPA có những trạng thái nào? persist và merge khác nhau thế nào?"
level: mid
access: pro
order: 40
tags: [entity-lifecycle, persist, merge]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
---

## Trả lời ngắn

Bốn trạng thái: transient/new (vừa `new`, chưa gắn context), managed (đang được context theo dõi), detached (từng managed nhưng context đã đóng hoặc `detach`/`clear`), removed (đã `remove`, sẽ DELETE khi flush). `persist` biến chính object new thành managed. `merge` copy trạng thái của object (thường là detached) vào một bản managed và trả về bản đó; object truyền vào vẫn detached.

## Giải thích sâu

```java
Order o = new Order();          // transient
em.persist(o);                  // managed, INSERT khi flush
em.detach(o);                   // detached
Order m = em.merge(o);          // m managed, o vẫn detached
em.remove(m);                   // removed
```

`merge` phải biết bản ghi có tồn tại không, nên thường SELECT theo id trước rồi copy field. `persist` trên entity detached ném `EntityExistsException`/`PersistentObjectException`.

Spring Data `save()` gọi `isNew()`: nếu id null (hoặc `@Version` null) thì `persist`, ngược lại `merge`. Vì vậy entity dùng id tự gán, ví dụ `@EmbeddedId` hay UUID tạo sẵn, luôn bị coi là "không mới": mỗi `save` chạy SELECT thừa rồi mới INSERT. Cách sửa: implement `Persistable<ID>` với cờ `isNew` (đánh dấu `@Transient`, đổi khi `@PostLoad`/`@PostPersist`), hoặc thêm `@Version`.

`findById` chạy SELECT ngay và trả `Optional`. `getReferenceById` trả proxy chưa load; hữu ích khi chỉ cần gán khoá ngoại (`order.setCustomer(repo.getReferenceById(id))`) mà không SELECT. Truy cập field của proxy khi id không tồn tại sẽ ném `EntityNotFoundException`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: entity managed có cần gọi `save()` sau khi sửa không? Không, dirty checking lo.
- Ý Senior: tránh dùng `merge` với object nhận từ request (DTO map thẳng vào entity) vì có thể ghi đè field null và bỏ qua kiểm tra nghiệp vụ; load entity rồi sửa có chủ đích.
- **Hiểu lầm thường gặp:** sau `merge(o)` thì `o` đã managed. Phải dùng giá trị trả về.
