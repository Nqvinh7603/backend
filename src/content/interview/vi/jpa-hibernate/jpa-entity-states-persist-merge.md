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

Bốn trạng thái: **transient** (mới tạo), **managed** (được theo dõi), **detached** (rời session), **removed**. **`persist`** biến **chính object** thành managed; **`merge`** trả về **bản managed khác**.

```mermaid
flowchart TD
  T["transient<br/>vừa new"] -->|"persist"| M["managed"]
  M -->|"đóng phiên, clear"| D["detached"]
  D -->|"merge trả bản khác"| M
  M -->|"remove"| R["removed<br/>DELETE khi flush"]
```

**3 ý phải nói:**

1. Sau `merge(o)` phải dùng giá trị trả về.
2. `save()` của Spring Data: id null thì persist, có id thì merge.
3. `getReferenceById` gán foreign key không cần SELECT.

## 1. Chuyển trạng thái trông thế nào?

Giống khách trong khách sạn: chưa check-in (transient), đang ở và được lễ tân theo dõi (managed), đã trả phòng (detached).

```java
Order o = new Order();     // transient
em.persist(o);             // managed
em.detach(o);              // detached
Order m = em.merge(o);     // m managed, o vẫn detached
```

## 2. `persist` khác `merge` thế nào?

| | `persist` | `merge` |
|---|---|---|
| Đầu vào | object mới | thường là object detached |
| Kết quả | chính object đó managed | bản managed khác |
| SQL | INSERT khi flush | thường SELECT trước, rồi copy field |

Id tự gán sẵn (UUID tạo trước) làm `save()` tưởng là bản cũ, chạy **SELECT thừa**; sửa bằng `Persistable` hoặc `@Version`.

## 3. `findById` khác `getReferenceById` ra sao?

- `findById`: SELECT ngay, trả `Optional`.
- `getReferenceById`: trả **proxy** chưa load, đủ để gán foreign key.

```java
order.setCustomer(customerRepo.getReferenceById(id));   // không SELECT customer
```

## Câu hỏi nối tiếp

- **Sửa entity managed có cần `save()`?** Không, dirty checking tự lưu.
- **Map DTO request thẳng vào entity rồi `merge`?** Tránh: dễ ghi đè field bằng null, bỏ qua kiểm tra nghiệp vụ.
- **Bẫy:** "Sau `merge(o)` thì `o` đã managed." Phải dùng giá trị trả về.
