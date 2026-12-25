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

Vị trí phần tử **chốt lúc chèn** theo `hashCode` (`HashMap`) hoặc `compareTo` (`TreeSet`). Sửa field dùng để hash thì phần tử **lạc chỗ**, và **không có lỗi nào báo**.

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

## 1. Hỏng trông thế nào?

Giống cất áo vào ngăn ghi "áo đỏ", rồi nhuộm áo thành xanh: bạn đi tìm ở ngăn "áo xanh" nên không thấy, mà áo vẫn nằm trong ngăn cũ.

```java
Set<Point> set = new HashSet<>();
Point p = new Point(1, 2);
set.add(p);
p.x = 9;                 // đổi field mà hashCode dùng
set.contains(p);         // false
set.remove(p);           // false, phần tử vẫn chiếm chỗ
```

## 2. `TreeSet` thì sao?

Cây đã xếp theo giá trị cũ; sửa field dùng trong `compareTo` thì cây mất thứ tự, việc tìm kiếm đi nhầm nhánh và trả sai.

## 3. Phòng tránh thế nào?

- Dùng key immutable: `String`, `Integer`, `record` với field không đổi.
- Cần đổi thì **remove → sửa → put** lại.
- Đừng dùng entity JPA có id do database sinh làm key.

## Câu hỏi nối tiếp

- **Production có triệu chứng gì?** Bộ nhớ tăng dần, cache trả miss dù dữ liệu đã có.
- **`record` có an toàn không?** An toàn nếu các field bên trong cũng immutable.
- **Bẫy:** "Sửa key sẽ ném exception." Không có lỗi nào, nên rất khó phát hiện.
