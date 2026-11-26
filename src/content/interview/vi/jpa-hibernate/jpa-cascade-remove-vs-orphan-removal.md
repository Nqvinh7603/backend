---
title: "CascadeType.REMOVE và orphanRemoval khác nhau ra sao?"
level: mid
access: free
order: 70
tags: [cascade, relationships]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby, jpa-many-to-many-vs-join-entity]
---

## Trả lời ngắn

Cả hai đều xoá entity con, nhưng ở hai tình huống khác nhau. `CascadeType.REMOVE` xoá con khi cha bị xoá (`em.remove(order)`). `orphanRemoval = true` xoá con khi nó bị tách khỏi cha (`order.getItems().remove(item)` hoặc set về null), dù cha vẫn còn. `orphanRemoval` bao gồm cả hành vi của REMOVE, và chỉ hợp với con thuộc sở hữu duy nhất của cha.

## Giải thích sâu

| Thao tác | REMOVE | orphanRemoval |
|---|---|---|
| `em.remove(order)` | Xoá items | Xoá items |
| `order.getItems().remove(i)` | Chỉ ngắt liên kết (hoặc lỗi FK nếu `order_id NOT NULL`) | DELETE item |
| `order.setItems(new ArrayList<>())` | Không xoá | Lỗi "collection was no longer referenced" |

Thay collection bằng instance mới khi có `orphanRemoval` gây lỗi vì Hibernate theo dõi chính collection cũ; hãy `clear()` rồi `addAll()`.

Các cạm bẫy cascade:

- Cascade REMOVE xoá từng dòng một: cha có 10.000 con thì 10.000 câu DELETE, mỗi con lại phải load trước. Với dữ liệu lớn dùng bulk delete hoặc `ON DELETE CASCADE` ở DB (kèm `@OnDelete`).
- Không bao giờ cascade REMOVE trên `@ManyToMany` hay từ con lên cha (`@ManyToOne`): xoá một sinh viên có thể xoá luôn môn học dùng chung.
- `CascadeType.ALL` chỉ hợp cho quan hệ composition, nơi con có vòng đời gắn chặt với cha (order → order items, aggregate trong DDD).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: cascade PERSIST dùng khi nào? Khi lưu aggregate root kéo theo các con mới.
- Ý Senior: soft delete (`deleted_at`, `@SQLDelete` + `@SQLRestriction`) thay đổi hoàn toàn bài toán cascade.
- **Hiểu lầm thường gặp:** cascade là ràng buộc ở database. Nó chỉ là hành vi của Hibernate trong bộ nhớ; SQL thuần không kích hoạt nó.
