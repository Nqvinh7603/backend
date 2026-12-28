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

`equals/hashCode` của entity phải giữ nguyên kết quả trước và sau khi lưu, kể cả với proxy. Dùng business key bất biến, hoặc id kèm `hashCode` hằng số.

```mermaid
flowchart TD
  Q1{"Id là UUID sinh<br/>trong constructor?"} -->|"có"| A["dùng id cho cả hai"]
  Q1 -->|"không"| Q2{"Có business key<br/>bất biến?"}
  Q2 -->|"có"| B["equals theo business key"]
  Q2 -->|"không"| C["equals theo id<br/>hashCode hằng số"]
```

**3 ý phải nói:**

1. `hashCode` theo id sinh lúc lưu làm `HashSet` không tìm thấy entity.
2. Dùng `instanceof` và getter vì có proxy.
3. Không dùng Lombok `@Data` trên entity.

## 1. `hashCode` theo id thay đổi sau `persist`

Dòng cuối của đoạn dưới trả `false`, dù `order` vẫn là object vừa thêm vào set:

```java
Set<Order> set = new HashSet<>();
set.add(order);              // hashCode tính khi id = null
em.persist(order); em.flush();
set.contains(order);         // false: hashCode đã đổi
```

Lúc `add`, id là `null` nên `HashSet` cất `order` vào bucket ứng với `null`. Sau `persist`, id có giá trị, `hashCode` ra số khác và `contains` tìm ở bucket khác.

## 2. `equals` theo id, `hashCode` là hằng số

```java
public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;   // proxy là lớp con
    return id != null && id.equals(other.getId());   // getter: field proxy chưa load
}
public int hashCode() { return Order.class.hashCode(); }   // hằng số, proxy cũng ra cùng giá trị
```

Hai entity chưa lưu đều có id `null`, nên phải kiểm `id != null` để chúng không bị coi là bằng nhau. So bằng `getClass()` thì entity thật và proxy của nó thành hai lớp khác nhau.

Cách này dồn mọi `Order` vào một bucket. Collection vài chục entity thì không đáng kể; set hàng nghìn phần tử thì nên dùng business key, hoặc UUID sinh trong constructor.

## 3. Lombok `@Data` kéo cả quan hệ lazy vào `equals`

`@Data` đưa mọi field vào `equals`, `hashCode` và `toString`. Chỉ cần log một `Order` là `items` bị load: còn session thì thêm câu SELECT, hết session thì `LazyInitializationException`. Quan hệ hai chiều còn gọi qua gọi lại tới `StackOverflowError`.

## Câu hỏi nối tiếp

- **Không override thì sao?** Java so theo object: đúng trong một persistence context, sai khi so cùng một dòng được load ở hai context.
- **`@EmbeddedId` thì sao?** Class làm khoá bắt buộc có `equals/hashCode` theo mọi field của khoá.
- **Bẫy:** Để IDE sinh `hashCode` từ id thì test với entity đã lưu vẫn xanh. Lỗi chỉ hiện khi thêm entity mới vào `Set` trước lúc lưu.
