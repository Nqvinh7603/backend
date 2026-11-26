---
title: "Hợp đồng equals và hashCode là gì? Vì sao override equals thì phải override hashCode?"
level: mid
access: pro
order: 240
tags: [equals, hashcode, collections]
posts: [bat-bien-equals-hashcode-va-final, java-collections-list-set-map, pet-project-thuc-hanh-phan-2]
related: [java-double-equals-vs-equals, java-immutable-class-design, bigdecimal-money-floating-point]
---

## Trả lời ngắn

`equals` phải phản xạ, đối xứng, bắc cầu, nhất quán và `x.equals(null)` là `false`. Quy tắc nối hai method: hai object `equals` nhau thì bắt buộc cùng `hashCode` (ngược lại không cần). `HashMap`/`HashSet` tìm bucket theo hash trước rồi mới gọi `equals`, nên override `equals` mà quên `hashCode` thì hai object "bằng nhau" rơi vào hai bucket khác nhau: `contains` trả `false`, `Set` chứa bản trùng.

## Giải thích sâu

```java
public final class Money {
    private final long amount; private final String currency;

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Money m)) return false;     // pattern matching Java 16+
        return amount == m.amount && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(amount, currency); }
}
// hoặc đơn giản: record Money(long amount, String currency) {}
```

### `getClass()` hay `instanceof`

- `instanceof`: cho phép lớp con bằng lớp cha, nhưng dễ phá tính đối xứng nếu lớp con thêm field vào `equals` (`point.equals(colorPoint)` true, chiều ngược lại false).
- `getClass() != o.getClass()`: an toàn đối xứng, nhưng phá Liskov (proxy của Hibernate là lớp con, sẽ không bằng entity gốc).
- Thực tế: class value nên `final` (hoặc record) rồi dùng `instanceof`, hết cả hai vấn đề.

### Entity JPA

Không dùng field tự sinh (`id` null trước khi persist) làm cơ sở `hashCode` mà để hash đổi sau khi lưu; object đã nằm trong `HashSet` sẽ bị "mất". Dùng natural/business key bất biến, hoặc `equals` theo `id` kèm `hashCode` trả hằng số theo class.

Field dùng trong `hashCode` của key không được đổi khi object đang nằm trong map; đó là lý do key nên bất biến.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Hai object khác nhau cùng hash có sao không?" → hợp lệ (collision), chỉ làm chậm tra cứu.
- `hashCode` trả hằng số vẫn đúng hợp đồng nhưng biến `HashMap` thành danh sách, tra cứu O(n) (hoặc O(log n) khi bucket thành cây).
- `compareTo` nên nhất quán với `equals`, nếu không `TreeSet` và `HashSet` cho kết quả khác nhau (ví dụ `BigDecimal`).
- **Hiểu lầm thường gặp:** "Cùng hashCode nghĩa là equals". Hash chỉ là bộ lọc nhanh, `equals` mới quyết định.
