---
title: "Entity JPA có những trạng thái nào? persist và merge khác nhau thế nào?"
level: mid
access: pro
order: 220
subtopic: persistence-context
tags: [entity-lifecycle, persist, merge]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
quiz:
  question: "`Order o` đang detached. Trong một transaction, gọi `em.merge(o)` rồi `o.setNote(...)`. Ghi chú mới có xuống DB không?"
  options:
    - "Có, vì `merge` biến chính `o` thành managed"
    - "Có, nhưng chỉ khi gọi thêm `flush()`"
    - "Lỗi vì sửa entity detached trong transaction"
    - "Không: `o` vẫn detached, phải sửa bản `merge` trả về"
  answer: 3
  why: "`merge` copy dữ liệu vào một bản managed khác và trả về bản đó; `o` vẫn detached nên sửa nó không được dirty checking. `persist` mới biến chính object thành managed."
---

## Trả lời ngắn

Entity có bốn trạng thái: **transient**, **managed**, **detached**, **removed**. **`persist`** biến **chính object** mới thành managed; **`merge`** copy dữ liệu vào **một bản managed khác** và trả về bản đó, object truyền vào vẫn detached.

```mermaid
flowchart TD
  T["transient<br/>vừa new"] -->|"persist"| M["managed<br/>context theo dõi"]
  M -->|"detach, clear, đóng context"| D["detached"]
  D -->|"merge trả bản khác"| M
  M -->|"remove"| R["removed<br/>DELETE khi flush"]
```

**3 ý phải nói:**

1. Sau **`merge(o)`** phải dùng **giá trị trả về**; `o` vẫn detached.
2. Spring Data **`save()`**: id null thì `persist`, có id thì `merge`; id tự gán gây **SELECT thừa**, sửa bằng `Persistable` hoặc `@Version`.
3. **`getReferenceById`** trả proxy, dùng để gán khoá ngoại **không cần SELECT**; `findById` thì SELECT ngay.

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

## Câu hỏi nối tiếp

- **Sửa entity managed có cần gọi `save()`?** Không, dirty checking lo.
- **Map DTO từ request thẳng vào entity rồi `merge`?** Tránh: có thể ghi đè field bằng null và bỏ qua kiểm tra nghiệp vụ. Load entity rồi sửa có chủ đích.
- **Entity detached khi nào?** Khi transaction/persistence context đóng, hoặc sau `clear()`/`detach()`.
- **Bẫy:** "Sau `merge(o)` thì `o` đã managed." Phải dùng giá trị trả về.
