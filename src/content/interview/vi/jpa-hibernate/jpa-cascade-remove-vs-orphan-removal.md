---
title: "CascadeType.REMOVE và orphanRemoval khác nhau ra sao?"
level: mid
access: free
order: 320
subtopic: relationships
tags: [cascade, relationships]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby, jpa-many-to-many-vs-join-entity]
---

## Trả lời ngắn

Cả hai đều xoá entity con, nhưng ở hai tình huống khác nhau. **`CascadeType.REMOVE`** xoá con **khi cha bị xoá**. **`orphanRemoval = true`** xoá con **khi nó bị tách khỏi cha**, dù cha vẫn còn. `orphanRemoval` bao gồm cả hành vi của REMOVE, và chỉ hợp khi con thuộc sở hữu duy nhất của cha.

## 1. Mỗi thao tác cho kết quả gì?

| Thao tác | REMOVE | orphanRemoval |
|---|---|---|
| `em.remove(order)` | Xoá items | Xoá items |
| `order.getItems().remove(i)` | Chỉ ngắt liên kết (hoặc lỗi FK nếu `order_id NOT NULL`) | DELETE item |
| `order.setItems(new ArrayList<>())` | Không xoá | Lỗi "collection was no longer referenced" |

## 2. Vì sao thay collection mới lại lỗi?

Với `orphanRemoval`, Hibernate theo dõi **chính collection cũ**. Gán collection khác là mất dấu. Sửa:

```java
order.getItems().clear();         // không gán list mới
order.getItems().addAll(newItems);
```

## 3. Cascade có bẫy gì?

- **Xoá từng dòng**: cha có 10.000 con là 10.000 câu DELETE, mỗi con còn phải load trước. Dữ liệu lớn thì bulk delete, hoặc `ON DELETE CASCADE` ở DB (kèm `@OnDelete`).
- **Sai hướng**: không bao giờ cascade REMOVE trên `@ManyToMany` hay từ con lên cha (`@ManyToOne`). Xoá một sinh viên có thể xoá luôn môn học dùng chung.
- **`CascadeType.ALL`** chỉ hợp cho **composition**: con sống chết cùng cha (order → order items, aggregate trong DDD).

## Tóm tắt

- REMOVE: xoá con khi xoá cha.
- orphanRemoval: xoá con khi bị tách khỏi cha.
- Có orphanRemoval thì `clear()` + `addAll()`, đừng gán collection mới.
- Không cascade REMOVE trên ManyToMany hay từ con lên cha.

## Câu hỏi nối tiếp

- **Cascade PERSIST dùng khi nào?** Khi lưu aggregate root kéo theo các con mới.
- **Soft delete thì sao?** `deleted_at` với `@SQLDelete` + `@SQLRestriction` biến DELETE thành UPDATE, đổi hẳn bài toán cascade.
- **Xoá cha có hàng nghìn con nhanh nhất?** Một câu bulk delete con theo `order_id`, rồi xoá cha; hoặc FK `ON DELETE CASCADE`.
- **Bẫy:** "Cascade là ràng buộc ở database." Nó chỉ là hành vi của Hibernate trong bộ nhớ; SQL thuần không kích hoạt nó.
