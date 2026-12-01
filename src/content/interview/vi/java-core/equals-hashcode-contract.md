---
title: "Hợp đồng equals và hashCode là gì? Vì sao override equals thì phải override hashCode?"
level: mid
access: pro
order: 340
subtopic: strings-equality
tags: [equals, hashcode, collections]
posts: [bat-bien-equals-hashcode-va-final, java-collections-list-set-map, pet-project-thuc-hanh-phan-2]
related: [java-double-equals-vs-equals, java-immutable-class-design, bigdecimal-money-floating-point, jpa-entity-equals-hashcode]
quiz:
  question: "`Point` override `equals` nhưng quên `hashCode`. `set.add(new Point(1, 2))` rồi `set.contains(new Point(1, 2))` với `HashSet` thường ra gì?"
  options:
    - "`true`, vì `HashSet` chỉ dùng `equals` để so phần tử"
    - "Lỗi biên dịch vì override `equals` mà thiếu `hashCode`"
    - "`false`: hash khác nên tìm sai bucket, `equals` không được gọi tới"
    - "Ném `IllegalStateException` ngay lúc `add`"
  answer: 2
  why: "`HashSet` chọn bucket theo `hashCode` trước rồi mới gọi `equals`. Hai object bằng nhau nhưng hash mặc định khác nhau thì rơi vào bucket khác, nên tìm không ra."
---

## Trả lời ngắn

Quy tắc gốc: **hai object `equals` nhau thì bắt buộc cùng `hashCode`** (chiều ngược lại không cần). `HashMap`/`HashSet` chọn bucket theo **hash trước**, rồi mới gọi `equals`, nên quên `hashCode` là map tìm không ra.

```mermaid
flowchart TD
  A["set.contains(m)"] -->|"gọi hashCode"| B["Chọn bucket"]
  B -->|"đúng bucket"| C["So bằng equals"]
  C --> D["Tìm thấy"]
  B -->|"quên hashCode: lệch bucket"| E["Không tìm thấy"]
```

**3 ý phải nói:**

1. **`equals` bằng thì `hashCode` bằng**; cùng hash chưa chắc `equals` (collision hợp lệ, chỉ chậm hơn).
2. HashMap chọn **bucket bằng hash** rồi mới `equals`; quên `hashCode` thì `contains` sai và `Set` chứa bản trùng.
3. Dùng **cùng tập field** cho cả hai, class value nên **`final` hoặc `record`**; field trong hash không được đổi khi object đang làm key.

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

Đừng dựa `hashCode` vào `id` tự sinh, vì `id` là `null` trước khi persist rồi mới đổi. Cách làm đúng ở câu [Cài equals/hashCode cho entity JPA](/interview/jpa-hibernate/jpa-entity-equals-hashcode/).

## Câu hỏi nối tiếp

- **Hai object khác nhau mà cùng hash có sao không?** Hợp lệ (collision), chỉ làm tra cứu chậm hơn.
- **`hashCode` trả hằng số có sai không?** Vẫn đúng hợp đồng, nhưng mọi phần tử vào một bucket: tra cứu O(n), hoặc O(log n) khi bucket đã thành cây.
- **`compareTo` liên quan gì?** Nên nhất quán với `equals`, nếu không `TreeSet` và `HashSet` cho kết quả khác nhau (ví dụ `BigDecimal`: `2.0` và `2.00`).
- **Bẫy:** "Cùng `hashCode` nghĩa là `equals`." Hash chỉ là bộ lọc nhanh, `equals` mới quyết định.
