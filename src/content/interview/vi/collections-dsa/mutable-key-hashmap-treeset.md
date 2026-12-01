---
title: "Sửa field của object đang làm key HashMap hoặc nằm trong TreeSet thì chuyện gì xảy ra?"
level: mid
access: pro
order: 330
subtopic: hashmap-inside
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
---

## Trả lời ngắn

Vị trí phần tử **chốt lúc chèn** theo `hashCode` (`HashMap`) hoặc `compareTo` (`TreeSet`). Sửa field dùng để băm hay so sánh thì phần tử **lạc chỗ**, và **không có exception nào báo**.

```mermaid
flowchart TD
  P["put(key 'A')"] --> BA["entry ở bucket của 'A'"]
  S["sửa key thành 'B'"] --> G["get(key) tìm ở bucket của 'B'"]
  G --> N["không thấy → null"]
  BA -.-> L["entry kẹt lại: memory leak"]
```

**3 ý phải nói:**

1. `get`/`contains` ra **`null`/`false`**, `remove` không xoá được.
2. Entry vẫn nằm trong map, chiếm bộ nhớ: **memory leak**.
3. Key phải **bất biến** (`String`, `record`); cần đổi thì **remove → sửa → put**.

## 1. Hỏng trông thế nào?

```java
class Key { String code; /* equals/hashCode theo code */ }
Map<Key, String> map = new HashMap<>();
Key k = new Key("A");
map.put(k, "value");
k.code = "B";              // hashCode đổi
map.get(k);                // null (tìm ở bucket của "B")
map.get(new Key("A"));     // null (đúng bucket nhưng equals thất bại)
map.size();                // 1 (entry vẫn còn, không ai lấy ra được)
```

## 2. `TreeSet`/`TreeMap` thì sao?

Cây đỏ-đen giả định **thứ tự giữa các node không đổi**. Sửa khoá làm cây vi phạm bất biến:
- tìm kiếm đi nhầm nhánh;
- có thể thêm được bản trùng;
- các thao tác sau đó cho kết quả không xác định.

`HashSet`, `PriorityQueue` cũng hỏng tương tự.

## 3. Phòng tránh thế nào?

- **Key bất biến**: `String`, `Long`, `UUID`, `record` với field final và kiểu bất biến.
- **`equals`/`hashCode`/`compareTo`** chỉ dựa trên field không đổi (khoá nghiệp vụ, ID).
- **Cần đổi khoá**: `remove` với giá trị cũ → sửa → `put` lại.
- **Entity JPA trong `HashSet`**: `hashCode` theo `id` tự sinh đổi sau `persist`, gây đúng lỗi này; dùng natural key hoặc `hashCode` hằng số theo class.
- **Copy phòng thủ** khi nhận key mutable (`Date`, `List`) từ ngoài vào.

## 4. Production có triệu chứng gì?

- Cache cục bộ **tăng mãi** dù hit rate thấp.
- `Set` báo **không chứa** phần tử vừa thêm.
- `remove` trả `false` không rõ lý do.
- Heap dump có nhiều entry với key "giống nhau".

## Câu hỏi nối tiếp

- **Vì sao `String` là key tốt?** Bất biến, và cache sẵn `hashCode` sau lần tính đầu.
- **Cách nhanh nhất để có key đúng?** `record` (Java 16+) với component bất biến.
- **Bẫy:** "Chỉ `HashMap` bị ảnh hưởng." `TreeMap`, `TreeSet`, `HashSet`, `PriorityQueue` đều hỏng khi phần tử bị sửa sau khi chèn.
