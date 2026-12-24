---
title: "CascadeType.REMOVE và orphanRemoval khác nhau ra sao?"
level: mid
access: pro
order: 320
subtopic: relationships
tags: [cascade, relationships]
posts: [jpa-quan-he-va-persistence-context]
related: [jpa-owning-side-mappedby, jpa-many-to-many-vs-join-entity]
quiz:
  question: "`Order.items` có `CascadeType.ALL` nhưng không có `orphanRemoval`. Gọi `order.getItems().remove(item)` rồi commit. Dòng của `item` trong DB thế nào?"
  options:
    - "Bị xoá, vì `CascadeType.ALL` đã gồm REMOVE"
    - "Bị xoá cùng toàn bộ các item còn lại"
    - "Vẫn còn: tách khỏi cha chỉ bị xoá khi có `orphanRemoval`"
    - "Lỗi constraint vì Hibernate xoá luôn dòng `order`"
  answer: 2
  why: "REMOVE chỉ xoá con khi chính cha bị xoá. Xoá con khi nó bị tách khỏi collection là việc của `orphanRemoval = true`."
  wrong:
    - "`ALL` có gồm REMOVE, nhưng REMOVE chỉ chạy khi chính `order` bị xoá, không phải khi item rời collection."
    - "Không có lệnh xoá nào được cascade ở đây; các item còn lại không hề bị đụng tới."
    - "`order` không bị xoá: gỡ một phần tử khỏi collection không phải là lệnh remove trên cha."
---

## Trả lời ngắn

**`CascadeType.REMOVE`** xoá con **khi cha bị xoá**. **`orphanRemoval = true`** xoá con **khi nó bị tách khỏi cha**, dù cha vẫn còn.

```mermaid
flowchart TD
  O["Order có items"] -->|"xoá order"| A["cả hai: xoá items"]
  O -->|"items.remove(i)"| Q{"orphanRemoval?"}
  Q -->|"có"| D["DELETE item"]
  Q -->|"không"| U["chỉ ngắt liên kết"]
```

**3 ý phải nói:**

1. `orphanRemoval` chỉ dùng khi con thuộc riêng một cha.
2. Có `orphanRemoval` thì `clear()` + `addAll()`, đừng gán list mới.
3. Cascade là việc của Hibernate, không phải constraint của database.

## 1. Mỗi thao tác cho kết quả gì?

Giống đơn hàng và các dòng hàng: huỷ cả đơn thì dòng hàng mất theo (REMOVE); gạch một dòng khỏi đơn thì dòng đó mất (orphanRemoval).

| Thao tác | REMOVE | orphanRemoval |
|---|---|---|
| `em.remove(order)` | xoá items | xoá items |
| `order.getItems().remove(i)` | dòng item vẫn còn | DELETE item |
| gán `new ArrayList<>()` | không xoá | lỗi "collection was no longer referenced" |

## 2. Vì sao gán collection mới lại lỗi?

Hibernate theo dõi **chính cái list cũ**; gán list khác là nó mất dấu.

```java
order.getItems().clear();          // đừng gán list mới
order.getItems().addAll(newItems);
```

## 3. Cascade có bẫy gì?

- Cha có 10.000 con là 10.000 câu DELETE; dữ liệu lớn thì xoá hàng loạt hoặc `ON DELETE CASCADE` ở DB.
- Không cascade REMOVE trên `@ManyToMany` hay từ con lên cha: xoá một sinh viên có thể xoá luôn môn học dùng chung.
- `CascadeType.ALL` chỉ hợp khi con sống chết cùng cha (đơn hàng và dòng hàng).

## Câu hỏi nối tiếp

- **Cascade PERSIST dùng khi nào?** Khi lưu cha kéo theo các con mới.
- **Soft delete thì sao?** `@SQLDelete` biến DELETE thành UPDATE `deleted_at`, bài toán cascade đổi hẳn.
- **Bẫy:** "Cascade là constraint ở database." Nó chỉ chạy trong Hibernate; SQL thuần không kích hoạt nó.
