---
title: "Bạn cài đặt equals/hashCode cho entity JPA thế nào?"
level: senior
access: pro
order: 240
subtopic: persistence-context
tags: [equals-hashcode, entity, identity]
posts: [orm-va-jpa]
related: [jpa-many-to-many-vs-join-entity, jpa-entity-states-persist-merge]
---

## Trả lời ngắn

`equals/hashCode` của entity phải **ổn định qua mọi trạng thái** (new, managed, detached) và **với cả proxy**. Hai cách an toàn: dựa trên **business key** bất biến và unique (email, ISBN), hoặc dựa trên **id** nhưng `hashCode` trả **hằng số** theo class, còn `equals` coi entity chưa có id là khác nhau. Không dùng `@Data`/`@EqualsAndHashCode` của Lombok trên entity.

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

## Tóm tắt

- Phải ổn định qua new, managed, detached và proxy.
- Business key bất biến, hoặc id + `hashCode` hằng số.
- Dùng `instanceof` và getter vì proxy.
- Không Lombok `@Data` trên entity.

## Câu hỏi nối tiếp

- **Không override thì sao?** Dùng identity của object: đúng trong một persistence context, sai khi so entity giữa các context hoặc detached.
- **`@EmbeddedId` thì sao?** Class `@Embeddable` làm khoá bắt buộc implement `equals/hashCode` theo mọi field của khoá.
- **Điểm nào cho thấy đã gặp lỗi thật?** Nhắc tới proxy: `instanceof` thay `getClass()`, getter thay field.
- **Bẫy:** "Cứ dùng id là đúng." Id `null` trước khi persist phá hợp đồng của `HashSet`.
