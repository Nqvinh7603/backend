---
title: "Hợp đồng equals và hashCode là gì? Vì sao override equals thì phải override hashCode?"
level: mid
access: pro
order: 340
subtopic: strings-equality
tags: [equals, hashcode, collections]
posts: [bat-bien-equals-hashcode-va-final, java-collections-list-set-map, pet-project-thuc-hanh-phan-2]
related: [java-double-equals-vs-equals, java-immutable-class-design, bigdecimal-money-floating-point]
---

## Trả lời ngắn

Quy tắc gốc: **hai object `equals` nhau thì bắt buộc cùng `hashCode`** (chiều ngược lại không cần). `HashMap`/`HashSet` tìm bucket theo hash trước rồi mới gọi `equals`, nên quên `hashCode` thì hai object "bằng nhau" nằm ở hai bucket khác nhau và map tìm không ra.

## 1. Hợp đồng của `equals` gồm những gì?

Năm điều kiện, đọc một lần là nhớ:

- **Phản xạ** (reflexive): `x.equals(x)` luôn `true`.
- **Đối xứng** (symmetric): `x.equals(y)` thì `y.equals(x)`.
- **Bắc cầu** (transitive): `x = y` và `y = z` thì `x = z`.
- **Nhất quán** (consistent): gọi lại nhiều lần cho cùng kết quả nếu object không đổi.
- **Với `null`**: `x.equals(null)` là `false`, không ném lỗi.

## 2. Quên `hashCode` thì hỏng ở đâu?

`HashMap` làm hai bước: dùng `hashCode` chọn bucket, rồi dùng `equals` so trong bucket đó. Hash khác nhau thì không bao giờ tới bước `equals`.

```java
class Money { /* có override equals, QUÊN hashCode */ }

Set<Money> set = new HashSet<>();
set.add(new Money(100, "VND"));
set.contains(new Money(100, "VND"));  // false (khác bucket)
set.add(new Money(100, "VND"));       // set giờ có 2 bản "trùng"
```

## 3. Viết đúng thế nào?

```java
public final class Money {
    private final long amount;
    private final String currency;

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Money m)) return false;   // pattern matching, Java 16+
        return amount == m.amount && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(amount, currency); }
}
// Gọn nhất: record Money(long amount, String currency) {}
```

Dùng **cùng một tập field** cho cả `equals` và `hashCode`. Class value nên `final` (hoặc là `record`).

## 4. `instanceof` hay `getClass()`?

| Tiêu chí | `instanceof` | `getClass() != o.getClass()` |
|---|---|---|
| Lớp con bằng lớp cha | Được | Không |
| Đối xứng khi lớp con thêm field | Dễ vỡ (`point.equals(colorPoint)` true, chiều ngược false) | An toàn |
| Proxy Hibernate (là lớp con) | Bằng entity gốc | Không bằng, phá Liskov |
| Khi dùng | Class `final` hoặc `record` | Khi buộc phải cho kế thừa |

Thực tế: làm class `final` rồi dùng `instanceof`, hết cả hai vấn đề.

## 5. Entity JPA thì sao?

**Không** dùng `id` tự sinh làm cơ sở `hashCode`: `id` là `null` trước khi persist, sau đó đổi, object đang nằm trong `HashSet` sẽ bị "mất".

- Dùng **business key bất biến** (mã đơn, email đã chuẩn hoá), hoặc
- `equals` theo `id` kèm `hashCode` trả **hằng số theo class**.

## Tóm tắt

- `equals` bằng nhau ⇒ `hashCode` bằng nhau; ngược lại không bắt buộc.
- HashMap chọn bucket bằng hash, rồi mới `equals`; quên `hashCode` là `contains` sai, `Set` có bản trùng.
- Cùng tập field cho cả hai method; class value nên `final` hoặc `record`.
- Field dùng trong `hashCode` không được đổi khi object đang làm key.
- Entity JPA: business key bất biến, hoặc `id` + hash hằng số.

## Câu hỏi nối tiếp

- **Hai object khác nhau mà cùng hash có sao không?** Hợp lệ (collision), chỉ làm tra cứu chậm hơn.
- **`hashCode` trả hằng số có sai không?** Vẫn đúng hợp đồng, nhưng mọi phần tử vào một bucket: tra cứu O(n), hoặc O(log n) khi bucket đã thành cây.
- **`compareTo` liên quan gì?** Nên nhất quán với `equals`, nếu không `TreeSet` và `HashSet` cho kết quả khác nhau (ví dụ `BigDecimal`: `2.0` và `2.00`).
- **Bẫy:** "Cùng `hashCode` nghĩa là `equals`." Hash chỉ là bộ lọc nhanh, `equals` mới quyết định.
