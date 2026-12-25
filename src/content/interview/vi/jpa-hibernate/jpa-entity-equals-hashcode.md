---
title: "Bạn cài đặt equals/hashCode cho entity JPA thế nào?"
level: senior
access: pro_only
order: 240
subtopic: persistence-context
tier: extended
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
  wrong:
    - "`contains` không so `==` trước: nó tìm bucket theo hashCode hiện tại, mà hashCode đã đổi nên tìm sai bucket."
    - "`HashSet` là collection thường của Java; Hibernate không biết entity đang nằm trong đó và không rehash gì."
    - "`hashCode` chỉ đọc field `id` của chính entity, không chạm quan hệ lazy nào nên không có exception."
---

## Trả lời ngắn

`equals/hashCode` của entity phải **không đổi qua mọi trạng thái**, kể cả với proxy. Dùng **business key** immutable, hoặc **id** kèm `hashCode` **hằng số**.

```mermaid
flowchart TD
  Q1{"Id là UUID sinh<br/>trong constructor?"} -->|"có"| A["dùng id cho cả hai"]
  Q1 -->|"không"| Q2{"Có business key<br/>bất biến?"}
  Q2 -->|"có"| B["equals theo business key"]
  Q2 -->|"không"| C["equals theo id<br/>hashCode hằng số"]
```

**3 ý phải nói:**

1. `hashCode` theo id sinh lúc lưu làm entity "biến mất" khỏi `HashSet`.
2. Dùng `instanceof` và getter vì có proxy.
3. Không dùng Lombok `@Data` trên entity.

## 1. Dùng thẳng id có gì sai?

Giống dán nhãn hộp theo số nhà kho sẽ cấp sau: lúc cất hộp chưa có số, cấp số rồi thì tìm theo nhãn mới không ra. Trước `persist` id là `null`, sau đó mới có giá trị.

```java
Set<Order> set = new HashSet<>();
set.add(order);              // hashCode tính khi id = null
em.persist(order); em.flush();
set.contains(order);         // false: hashCode đã đổi
```

## 2. Viết theo id cho đúng thế nào?

```java
public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;   // proxy là lớp con
    return id != null && id.equals(other.getId());   // getter: field proxy chưa load
}
public int hashCode() { return Order.class.hashCode(); }   // hằng số, proxy cũng ra cùng giá trị
```

`hashCode` hằng số dồn mọi entity vào một ô, nhưng collection entity thường nhỏ nên chấp nhận được.

## 3. Vì sao tránh Lombok `@Data`?

Nó đưa **mọi field** vào `equals`/`hashCode`/`toString`, kể cả quan hệ lazy: kích hoạt load ngầm (`LazyInitializationException`, N+1) và đệ quy vô hạn với quan hệ hai chiều.

## Câu hỏi nối tiếp

- **Không override thì sao?** So theo object, đúng trong một persistence context nhưng sai khi so entity giữa các context.
- **`@EmbeddedId` thì sao?** Class làm khoá bắt buộc có `equals/hashCode` theo mọi field của khoá.
- **Bẫy:** "Cứ dùng id là đúng." Id `null` trước khi lưu phá hợp đồng của `HashSet`.
