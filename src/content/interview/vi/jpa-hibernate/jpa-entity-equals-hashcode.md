---
title: "Bạn cài đặt equals/hashCode cho entity JPA thế nào?"
level: senior
access: pro
order: 160
tags: [equals-hashcode, entity, identity]
posts: [orm-va-jpa]
related: [jpa-many-to-many-vs-join-entity, jpa-entity-states-persist-merge]
---

## Trả lời ngắn

`equals/hashCode` của entity phải ổn định qua mọi trạng thái (new, managed, detached) và với cả proxy. Hai cách an toàn: dựa trên business key bất biến và unique (email, mã ISBN), hoặc dựa trên id nhưng `hashCode` trả về hằng số theo class, còn `equals` coi entity chưa có id là khác nhau. Không dùng `@Data`/`@EqualsAndHashCode` của Lombok trên entity.

## Giải thích sâu

Vấn đề với id sinh tự động: trước `persist`, id là `null`; sau flush, id có giá trị. Nếu `hashCode` dựa trên id, entity đã bỏ vào `HashSet` lúc còn mới sẽ "biến mất" sau khi lưu vì nằm sai bucket.

```java
@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;      // instanceof, không getClass(): proxy là lớp con
    return id != null && id.equals(other.getId());      // getter, vì field của proxy chưa load
}
@Override public int hashCode() { return getClass().hashCode(); }
```

`hashCode` hằng số làm mọi entity cùng bucket, nhưng collection của entity thường nhỏ nên chấp nhận được. Nếu id là UUID sinh sẵn trong constructor thì dùng thẳng id cho cả hai method, đơn giản nhất.

Lý do tránh Lombok `@Data`/`@EqualsAndHashCode`/`@ToString` mặc định: chúng đưa mọi field vào, kể cả collection LAZY. Gọi `hashCode` hoặc `toString` sẽ kích hoạt lazy load, có thể gây `LazyInitializationException`, N+1, hoặc đệ quy vô hạn với quan hệ hai chiều.

`@Embeddable` dùng làm `@EmbeddedId` thì bắt buộc implement `equals/hashCode` theo mọi field của khoá.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: không override thì sao? Dùng identity của object, đúng trong một persistence context, sai khi so entity giữa các context/detached.
- Ý Senior: nhắc tới proxy (`instanceof`, getter) là điểm phân biệt người từng gặp lỗi thật.
- **Hiểu lầm thường gặp:** cứ dùng id là đúng. Id `null` trước khi persist phá vỡ hợp đồng của `HashSet`.
