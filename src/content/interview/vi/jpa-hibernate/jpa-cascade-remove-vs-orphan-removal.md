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

`CascadeType.REMOVE` xoá con khi cha bị xoá. `orphanRemoval = true` còn xoá con khi nó bị gỡ khỏi cha, dù cha vẫn còn.

```mermaid
flowchart TD
  O["Order có items"] -->|"xoá order"| A["cả hai: xoá items"]
  O -->|"items.remove(i)"| Q{"orphanRemoval?"}
  Q -->|"có"| D["DELETE item"]
  Q -->|"không"| U["chỉ ngắt liên kết"]
```

**3 ý phải nói:**

1. `orphanRemoval` chỉ dùng khi con thuộc riêng một cha.
2. Thay danh sách thì `clear()` + `addAll()`, đừng gán list mới.
3. Cascade là việc của Hibernate, database không biết.

## 1. `CascadeType.ALL` không xoá con bị gỡ khỏi list

Code gọi `order.getItems().remove(item)` rồi commit, không lỗi gì. Trong database dòng đó vẫn còn, vì `items` chỉ có `CascadeType.ALL`. Trong `ALL` có REMOVE, nhưng REMOVE chờ tới khi chính `order` bị xoá.

Thêm `orphanRemoval = true` thì lúc flush, Hibernate thấy item đã rời list và gửi `DELETE`. Còn khi gọi `em.remove(order)`, hai cách cho kết quả như nhau: các item bị xoá theo.

## 2. Thay danh sách con bằng `clear()` và `addAll()`

Form sửa đơn gửi về danh sách món mới, và cách viết tự nhiên là `order.setItems(newItems)`. Với `orphanRemoval`, Hibernate ném lỗi "collection was no longer referenced", vì nó đang theo dõi chính cái list đã nạp lên. Giữ list đó, thay phần tử bên trong:

```java
order.getItems().clear();          // đừng gán list mới
order.getItems().addAll(newItems);
```

## 3. Không đặt cascade REMOVE trên `@ManyToMany`

Đặt cascade REMOVE trên `@ManyToMany` thì xoá một sinh viên có thể kéo theo môn học mà người khác đang học. Đặt từ con lên cha cũng nguy hiểm như vậy. `CascadeType.ALL` chỉ hợp với con chỉ tồn tại cùng cha, như dòng hàng của một đơn.

## 4. Dùng bulk delete khi cha có nhiều con

Cha có 10.000 con thì Hibernate gửi đủ 10.000 câu `DELETE`. Nên thay bằng một câu bulk delete, hoặc để `ON DELETE CASCADE` ở database lo.

## Câu hỏi nối tiếp

- **Cascade PERSIST dùng khi nào?** Khi lưu cha thì lưu luôn các con mới.
- **Soft delete thì sao?** `@SQLDelete` biến `DELETE` thành `UPDATE` cột `deleted_at`, nên `ON DELETE CASCADE` ở database không chạy.
- **Bẫy:** Chạy `DELETE FROM orders` bằng SQL thuần rồi chờ cascade dọn item. Hibernate không tham gia, nên bạn gặp lỗi khoá ngoại hoặc để lại dòng mồ côi.
