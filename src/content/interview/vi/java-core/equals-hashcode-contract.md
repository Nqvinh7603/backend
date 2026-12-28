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
  wrong:
    - "`HashSet` dùng `hashCode` để chọn bucket trước, tới đúng bucket rồi mới gọi `equals`."
    - "Compiler không kiểm tra hợp đồng này; code vẫn biên dịch, cùng lắm IDE hay linter cảnh báo."
    - "`add` không kiểm tra gì về hợp đồng, nó vẫn thêm phần tử bình thường."
---

## Trả lời ngắn

Hai object `equals` nhau thì phải cùng `hashCode`. `HashMap`, `HashSet` dùng hash để chọn bucket trước, rồi mới so `equals`.

```mermaid
flowchart TD
  A["set.contains(m)"] -->|"gọi hashCode"| B["Chọn bucket"]
  B -->|"đúng bucket"| C["So bằng equals"]
  C --> D["Tìm thấy"]
  B -->|"quên hashCode: lệch bucket"| E["Không tìm thấy"]
```

**3 ý phải nói:**

1. Quên `hashCode` thì `contains` tìm không ra.
2. Cùng hash chưa chắc `equals`, vẫn hợp lệ.
3. Dùng cùng các field cho cả hai, gọn nhất là `record`.

## 1. Quên `hashCode` làm `contains` trả `false`

```java
Set<Money> set = new HashSet<>();   // Money có equals, QUÊN hashCode
set.add(new Money(100, "VND"));
set.contains(new Money(100, "VND")); // false (khác bucket)
```

Hai object này `equals` nhau, nhưng `HashSet` không hỏi tới `equals` ngay. Nó gọi `hashCode()` để biết phải tìm ở bucket nào. `Money` chưa override `hashCode` nên dùng bản mặc định của `Object`, gần như mỗi object một số. Object thứ hai vì thế bị tìm ở bucket khác, không thấy gì và trả `false`.

Compiler không báo gì. Lỗi thường lộ ra dưới dạng `Set` có phần tử trùng, hoặc `map.get` trả `null` dù key rõ ràng đã có.

## 2. Dùng `record` để sinh `equals` và `hashCode`

```java
record Money(long amount, String currency) {} // tự sinh equals + hashCode
// Class thường: equals so amount, currency
// hashCode: return Objects.hash(amount, currency);
```

Chỉ chứa dữ liệu thì chọn `record`, sau này thêm field cũng không sợ quên sửa một trong hai method. Phải viết class thường thì dùng đúng các field đó ở cả `equals` lẫn `hashCode`.

Field đã tính vào hash thì đừng đổi khi object đang làm key. Đổi xong hash mới chỉ sang bucket khác, còn entry vẫn nằm ở bucket cũ, tìm không ra nữa.

## 3. `equals` và `hashCode` cho entity JPA

Entity có `id` tự sinh cũng bị đổi hash giữa chừng: `id` là `null` trước khi lưu, lưu xong mới có số. Cách viết riêng cho entity nằm ở câu [Cài equals/hashCode cho entity JPA](https://steelreed.com/interview/jpa-hibernate/jpa-entity-equals-hashcode/).

## Câu hỏi nối tiếp

- **`hashCode` luôn trả cùng một số có sai không?** Đúng quy tắc, nhưng mọi phần tử dồn vào một bucket, tìm rất chậm.
- **`equals` cần đảm bảo gì?** `x.equals(x)` đúng, đối xứng, bắc cầu, và `x.equals(null)` là `false`.
- **Bẫy:** So hai `hashCode` rồi kết luận hai object bằng nhau là sai. `int` chỉ có 2³² giá trị nên trùng hash là chuyện thường, `equals` mới quyết định.
