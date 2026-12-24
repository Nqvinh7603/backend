---
title: "Collectors.groupingBy và partitioningBy dùng thế nào? Downstream collector là gì?"
level: mid
access: pro
order: 750
subtopic: lambda-streams
tags: [stream, collectors, groupingby]
posts: [lambda-va-stream-api]
related: [java-stream-collectors-tomap-reduce, java-stream-pipeline-lazy-map-flatmap, where-vs-having-group-by]
quiz:
  question: "`orders.stream().collect(partitioningBy(o -> o.amount() > 1000))` khi không đơn nào trên 1000. Map kết quả là gì?"
  options:
    - "Chỉ có key `false`, vì nhóm `true` không có phần tử"
    - "Có đủ key `true` và `false`, `true` là list rỗng"
    - "Map rỗng, vì không có nhóm nào khớp"
    - "Ném exception vì nhóm `true` rỗng"
  answer: 1
  why: "`partitioningBy` luôn trả đủ hai key `true`/`false`, kể cả nhóm rỗng. `groupingBy(x -> bool)` thì chỉ có key của nhóm thực sự có phần tử."
  wrong:
    - "Đó là hành vi của `groupingBy`; `partitioningBy` luôn tạo sẵn cả hai key."
    - "Map luôn có đúng hai entry: mọi đơn rơi vào `false`, còn `true` là list rỗng."
    - "Nhóm rỗng là hợp lệ; nó chỉ trả về một list rỗng cho key đó."
---

## Trả lời ngắn

**`groupingBy`** chia phần tử thành từng nhóm, giống `GROUP BY` trong SQL. **`partitioningBy`** chia đôi theo điều kiện và **luôn có đủ hai nhóm `true`, `false`**.

```mermaid
flowchart TD
  O["orders.stream()"] -->|"groupingBy(status)"| G["status → List of Order"]
  G -->|"downstream counting()"| C["status → Long"]
  G -->|"downstream mapping(...)"| S["status → Set tên"]
  O -->|"partitioningBy(isPaid)"| P["luôn đủ key true, false"]
```

**3 ý phải nói:**

1. Kết quả mặc định là `Map<Key, List<T>>`.
2. Tham số thứ hai quyết định mỗi nhóm thành gì, như `counting()`.
3. Nhóm rỗng vẫn có key trong `partitioningBy`.

## 1. Nhóm cơ bản thế nào?

Giống chia học sinh theo lớp: mỗi lớp một danh sách.

```java
Map<Status, List<Order>> byStatus = orders.stream()
    .collect(groupingBy(Order::status));            // {PAID=[...], NEW=[...]}
Map<Status, Long> counts = orders.stream()
    .collect(groupingBy(Order::status, counting())); // {PAID=12, NEW=3}
```

Cần key theo thứ tự thì truyền `TreeMap::new`.

## 2. `partitioningBy` khác `groupingBy(x -> boolean)` ở đâu?

| | `partitioningBy` | `groupingBy` với key boolean |
|---|---|---|
| Số key | luôn đủ `true`, `false` | chỉ nhóm có phần tử |
| Nhóm rỗng | vẫn có, list rỗng | không có key |

```java
Map<Boolean, List<User>> parts = users.stream().collect(partitioningBy(User::isActive));
parts.get(false); // không bao giờ null
```

## 3. Lọc trước hay lọc bên trong nhóm?

- `filter` trước `groupingBy`: nhóm hết phần tử thì mất luôn key.
- `groupingBy(k, filtering(p, toList()))`: giữ key với list rỗng, hợp cho báo cáo.

## Câu hỏi nối tiếp

- **Dữ liệu nằm trong database thì sao?** Dùng `GROUP BY` trong SQL, đừng kéo cả triệu dòng lên để nhóm.
- **Hàm phân nhóm trả `null` thì sao?** Ném `NullPointerException`; đổi `null` thành giá trị mặc định trước.
- **Bẫy:** "`maxBy` trả thẳng phần tử." Nó trả `Optional`.
