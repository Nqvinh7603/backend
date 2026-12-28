---
title: "Sửa field của object đang làm key HashMap hoặc nằm trong TreeSet thì chuyện gì xảy ra?"
level: mid
access: pro
order: 330
subtopic: hashmap-inside
tier: extended
tags: [collections, immutability, hashmap]
posts: [java-collections-ben-trong-jdk, treemap-comparator-va-iterator]
related: [equals-hashcode-contract, hashmap-internals, comparator-contract-pitfalls]
quiz:
  question: "Dùng object `p` làm key `HashMap`, rồi sửa một field mà `hashCode()` dùng. Gọi `map.get(p)` ra gì?"
  options:
    - "Value cũ, vì map giữ tham chiếu tới chính object `p`"
    - "Thường là `null`, dù entry vẫn còn nằm trong map"
    - "`ConcurrentModificationException`, vì key bị sửa"
    - "Value cũ, vì map tự rehash entry khi field đổi"
  answer: 1
  why: "Vị trí bucket chốt theo hash lúc `put`; hash mới trỏ sang chỗ khác nên không tìm thấy, và không có exception nào báo. Entry vẫn nằm đó chiếm bộ nhớ: memory leak."
  wrong:
    - "Map có giữ tham chiếu tới `p`, nhưng `get` tìm theo hash trước. Hash mới trỏ sang bucket khác nên không gặp entry."
    - "`HashMap` không biết key bị sửa nên chẳng ném gì. CME chỉ đến từ iterator khi map bị thêm bớt entry."
    - "Map không theo dõi field của key; entry vẫn nằm yên ở bucket tính từ hash cũ."
---

## Trả lời ngắn

`HashMap` và `TreeSet` xếp chỗ cho phần tử một lần, lúc thêm vào. Sửa field dùng trong `hashCode` hay `compareTo` thì lần tìm sau đi nhầm chỗ, không có exception nào.

```mermaid
flowchart TD
  P["put(key 'A')"] --> BA["entry ở bucket của 'A'"]
  S["sửa key thành 'B'"] --> G["get(key) tìm ở bucket của 'B'"]
  G --> N["không thấy → null"]
  BA -.-> L["entry kẹt lại: memory leak"]
```

**3 ý phải nói:**

1. `get` ra `null`, `remove` không xoá được.
2. Entry vẫn nằm đó: rò rỉ bộ nhớ.
3. Key phải immutable: `String`, `record`.

## 1. `contains` trả `false` dù `Point` vẫn nằm trong set

`set.add(p)` tính hash từ (1, 2), chọn bucket và lưu luôn hash đó vào node. Dòng `p.x = 9` chỉ đổi object, còn set không hề hay biết.

```java
Set<Point> set = new HashSet<>();
Point p = new Point(1, 2);
set.add(p);
p.x = 9;                 // đổi field mà hashCode dùng
set.contains(p);         // false
set.remove(p);           // false, phần tử vẫn chiếm chỗ
```

`contains` tính hash từ (9, 2) nên thường tìm sang bucket khác. Có trúng bucket cũ thì hash lưu trong node cũng không khớp. `set.size()` vẫn là 1. Với `HashMap` thì `get` và `remove` hỏng y như vậy.

## 2. `TreeSet` rẽ nhầm nhánh sau khi giá trị so sánh đổi

`TreeSet` đang có 10, 20, 30 với 20 ở gốc. Sửa object 10 thành 40 thì nó vẫn nằm bên trái 20. Tìm 40, cây so với 20 rồi rẽ phải, qua 30 là hết đường và trả `false`. Duyệt set sẽ ra 40, 20, 30, sai thứ tự.

## 3. Dùng key immutable, hoặc lấy ra trước khi sửa

`String`, `Integer` hay `record` có các field immutable đều dùng làm key được. Buộc phải đổi giá trị thì `remove` trước, sửa, rồi thêm lại.

Entity JPA có id do database sinh cũng dính lỗi này nếu `hashCode` tính theo id: trước khi lưu id là `null`, lưu xong thì hash đổi. Dùng chính id làm key, sau khi đã lưu, thì an toàn hơn.

## Câu hỏi nối tiếp

- **Production có triệu chứng gì?** Bộ nhớ tăng dần, cache trả miss dù dữ liệu đã có.
- **`record` có an toàn không?** An toàn nếu các field bên trong cũng immutable; `record` chứa `List` sửa được thì vẫn hỏng.
- **Bẫy:** Đừng chờ một exception báo rằng key đã bị sửa. Map chỉ trả `null`, nên lỗi này dễ bị tưởng là thiếu dữ liệu.
