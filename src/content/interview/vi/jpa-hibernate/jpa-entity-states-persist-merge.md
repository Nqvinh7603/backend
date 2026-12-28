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
  wrong:
    - "`merge` chép dữ liệu sang một bản managed khác rồi trả về bản đó. Biến chính object thành managed là việc của `persist`."
    - "`flush()` chỉ gửi thay đổi của entity managed. `o` vẫn detached nên flush bao nhiêu lần cũng không thấy nó."
    - "Sửa object detached không gây lỗi gì; Hibernate đơn giản là không theo dõi nó nên thay đổi bị bỏ qua."
---

## Trả lời ngắn

Entity có bốn trạng thái: transient (mới tạo), managed (được theo dõi), detached (rời session), removed. `persist` biến chính object thành managed, `merge` trả về bản managed khác.

```mermaid
flowchart TD
  T["transient<br/>vừa new"] -->|"persist"| M["managed"]
  M -->|"đóng phiên, clear"| D["detached"]
  D -->|"merge trả bản khác"| M
  M -->|"remove"| R["removed<br/>DELETE khi flush"]
```

**3 ý phải nói:**

1. Sau `merge(o)` phải dùng giá trị trả về.
2. `save()`: id null thì persist, có id thì merge.
3. `getReferenceById` gán foreign key không cần SELECT.

## 1. Trạng thái entity qua `persist`, `detach` và `merge`

Dòng `new Order()` chỉ tạo một object Java, Hibernate chưa biết gì về nó. Sau `persist` thì Hibernate theo dõi, bạn sửa field nào là tới lúc flush field đó xuống DB.

```java
Order o = new Order();     // transient
em.persist(o);             // managed
em.flush();                // INSERT
em.detach(o);              // detached
Order m = em.merge(o);     // m managed, o vẫn detached
```

Tới dòng cuối thì có hai object cho cùng một đơn. Hibernate SELECT đơn đó lên thành `m`, chép các field từ `o` sang rồi trả `m`. Gọi tiếp `o.setNote("giao sáng")` sẽ không có UPDATE nào, vì Hibernate không theo dõi `o`. Phải gọi trên `m`.

## 2. UUID gán sẵn làm `save()` chạy thừa một SELECT

`save()` của Spring Data nhìn id để đoán: null là bản mới, có rồi là bản cũ. Bạn tự gán UUID trước khi lưu thì nó đoán sai, gọi `merge`, và tốn một câu SELECT chỉ để biết chưa có dòng nào.

Có hai cách sửa: thêm field `@Version Long version` (null nghĩa là mới), hoặc cho entity implement `Persistable` rồi tự trả lời `isNew()`.

## 3. Gán foreign key bằng `getReferenceById`

Cột `customer_id` chỉ cần id. `findById` sẽ SELECT cả dòng khách, còn `getReferenceById` trả một proxy mới mang mỗi id:

```java
order.setCustomer(customerRepo.getReferenceById(id));   // không SELECT customer
```

Đổi lại, id không có thật thì tới lúc INSERT mới báo lỗi ràng buộc foreign key. Cần kiểm tra khách có tồn tại thì dùng `findById`.

## Câu hỏi nối tiếp

- **Sửa entity managed có cần `save()`?** Không, dirty checking tự lưu khi flush.
- **Map DTO request thẳng vào entity rồi `merge` được không?** Nên tránh. Field nào client không gửi sẽ là null và đè lên dữ liệu đang có.
- **Bẫy:** Gọi `merge(o)` rồi sửa tiếp `o` thì thay đổi mất mà không có lỗi nào báo.
