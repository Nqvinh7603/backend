---
title: "Entity JPA có những trạng thái nào? persist và merge khác nhau thế nào?"
level: mid
access: pro
order: 220
subtopic: persistence-context
tags: [entity-lifecycle, persist, merge]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
---

## Trả lời ngắn

Bốn trạng thái: **transient** (vừa `new`), **managed** (context đang theo dõi), **detached** (từng managed nhưng context đã đóng hoặc bị `detach`/`clear`), **removed** (sẽ DELETE khi flush). **`persist`** biến **chính object** new thành managed. **`merge`** copy trạng thái của object vào **một bản managed khác** và trả về bản đó; object truyền vào vẫn detached.

## 1. Chuyển trạng thái trông thế nào?

```java
Order o = new Order();          // transient
em.persist(o);                  // managed, INSERT khi flush
em.detach(o);                   // detached
Order m = em.merge(o);          // m managed, o vẫn detached
em.remove(m);                   // removed, DELETE khi flush
```

## 2. persist khác merge thế nào?

| Tiêu chí | `persist` | `merge` |
|---|---|---|
| Đầu vào | Object new | Thường là object detached |
| Kết quả | Chính object đó thành managed | Trả về bản managed khác |
| SQL | INSERT khi flush | Thường SELECT theo id trước, rồi copy field |
| Gọi trên entity detached | Ném `EntityExistsException`/`PersistentObjectException` | Bình thường |

## 3. Spring Data `save()` chọn cái nào?

Gọi `isNew()`: id null (hoặc `@Version` null) thì `persist`, ngược lại `merge`. Entity có **id tự gán** (`@EmbeddedId`, UUID tạo sẵn) luôn bị coi là "không mới": mỗi `save` chạy **SELECT thừa** rồi mới INSERT.

**Sửa**: implement `Persistable<ID>` với cờ `isNew` (`@Transient`, đổi trong `@PostLoad`/`@PostPersist`), hoặc thêm `@Version`.

## 4. `findById` khác `getReferenceById` ra sao?

- **`findById`**: SELECT ngay, trả `Optional`.
- **`getReferenceById`**: trả **proxy chưa load**. Hợp khi chỉ cần gán khoá ngoại mà không SELECT:

```java
order.setCustomer(customerRepo.getReferenceById(id));   // không SELECT customer
```

Truy cập field của proxy khi id không tồn tại sẽ ném `EntityNotFoundException`.

## Tóm tắt

- Bốn trạng thái: transient, managed, detached, removed.
- `persist` làm chính object managed; `merge` trả bản managed mới.
- `save()` với id tự gán gây SELECT thừa: dùng `Persistable` hoặc `@Version`.
- `getReferenceById` để gán khoá ngoại không cần SELECT.

## Câu hỏi nối tiếp

- **Sửa entity managed có cần gọi `save()`?** Không, dirty checking lo.
- **Map DTO từ request thẳng vào entity rồi `merge`?** Tránh: có thể ghi đè field bằng null và bỏ qua kiểm tra nghiệp vụ. Load entity rồi sửa có chủ đích.
- **Entity detached khi nào?** Khi transaction/persistence context đóng, hoặc sau `clear()`/`detach()`.
- **Bẫy:** "Sau `merge(o)` thì `o` đã managed." Phải dùng giá trị trả về.
