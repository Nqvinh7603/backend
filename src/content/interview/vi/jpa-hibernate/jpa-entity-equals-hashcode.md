---
title: "Bạn cài đặt equals/hashCode cho entity JPA thế nào?"
level: senior
access: pro
order: 240
subtopic: persistence-context
tags: [equals-hashcode, entity, identity]
posts: [orm-va-jpa]
related: [jpa-many-to-many-vs-join-entity, jpa-entity-states-persist-merge]
quiz:
  question: "Entity có `hashCode()` tính theo `id` sinh lúc persist. Bạn thêm entity mới vào `HashSet` rồi persist. Sau đó `set.contains(entity)` trả gì?"
  options:
    - "`true`, vì vẫn là cùng một object"
    - "`false`: hashCode đổi khi id từ `null` thành có giá trị"
    - "`true`, vì Hibernate cập nhật lại bucket của `HashSet`"
    - "Ném `LazyInitializationException` khi tính hashCode"
  answer: 1
  why: "`HashSet` cất entity theo hashCode lúc thêm; id đổi thì hashCode đổi, tìm sai bucket nên `contains` trả false. Sửa bằng `hashCode` trả hằng số và `equals` theo id khác null."
---

## Trả lời ngắn

`equals/hashCode` của entity phải **ổn định qua mọi trạng thái** (new, managed, detached) và **với cả proxy**. Dựa trên **business key** bất biến, hoặc dựa trên **id** với `hashCode` trả **hằng số**; không dùng Lombok `@Data`.

```mermaid
flowchart TD
  Q1{"Id là UUID sinh<br/>trong constructor?"} -->|"có"| A["dùng id cho cả hai"]
  Q1 -->|"không"| Q2{"Có business key<br/>bất biến, unique?"}
  Q2 -->|"có"| B["equals theo business key"]
  Q2 -->|"không"| C["equals theo id<br/>hashCode hằng số"]
```

**3 ý phải nói:**

1. `hashCode` theo id **sinh lúc persist** làm entity trong `HashSet` **"biến mất"** sau khi lưu, vì id đổi từ `null`.
2. Dùng **`instanceof`** thay `getClass()` và **getter** thay field, vì **proxy** là lớp con chưa load field.
3. **Không Lombok `@Data`/`@EqualsAndHashCode`** trên entity: nó dùng mọi field, kể cả quan hệ lazy.

## 1. Dùng thẳng id có gì sai?

Trước `persist`, id là `null`; sau flush, id có giá trị. `hashCode` theo id thì entity bỏ vào `HashSet` lúc còn mới sẽ **"biến mất"** sau khi lưu, vì nằm sai bucket.

```java
Set<Order> set = new HashSet<>();
set.add(order);              // hashCode tính khi id = null
em.persist(order); em.flush();
set.contains(order);         // false: hashCode đã đổi
```

## 2. Cách viết theo id cho đúng?

```java
@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;   // instanceof, không getClass(): proxy là lớp con
    return id != null && id.equals(other.getId());   // getter, vì field của proxy chưa load
}
@Override public int hashCode() { return getClass().hashCode(); }
```

`hashCode` hằng số dồn mọi entity vào một bucket, nhưng collection entity thường nhỏ nên chấp nhận được. Id là **UUID sinh sẵn trong constructor** thì dùng thẳng id cho cả hai, đơn giản nhất.

## 3. Vì sao tránh Lombok `@Data`?

`@Data`, `@EqualsAndHashCode`, `@ToString` mặc định đưa **mọi field** vào, kể cả collection LAZY:

- **Kích hoạt lazy load**: `LazyInitializationException` hoặc N+1.
- **Đệ quy vô hạn** với quan hệ hai chiều.

## Câu hỏi nối tiếp

- **Không override thì sao?** Dùng identity của object: đúng trong một persistence context, sai khi so entity giữa các context hoặc detached.
- **`@EmbeddedId` thì sao?** Class `@Embeddable` làm khoá bắt buộc implement `equals/hashCode` theo mọi field của khoá.
- **Điểm nào cho thấy đã gặp lỗi thật?** Nhắc tới proxy: `instanceof` thay `getClass()`, getter thay field.
- **Bẫy:** "Cứ dùng id là đúng." Id `null` trước khi persist phá hợp đồng của `HashSet`.
