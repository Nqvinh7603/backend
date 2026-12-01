---
title: "Collectors.groupingBy và partitioningBy dùng thế nào? Downstream collector là gì?"
level: mid
access: free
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
---

## Trả lời ngắn

**`groupingBy(classifier)`** chia phần tử thành **`Map<K, List<T>>`**, giống `GROUP BY` trong SQL; tham số thứ hai là **downstream collector** quyết định mỗi nhóm thành gì. **`partitioningBy(predicate)`** luôn ra **hai nhóm `true`/`false`**.

```mermaid
flowchart TD
  O["orders.stream()"] -->|"groupingBy(status)"| G["status → List of Order"]
  G -->|"downstream counting()"| C["status → Long"]
  G -->|"downstream mapping(...)"| S["status → Set tên"]
  O -->|"partitioningBy(isPaid)"| P["luôn đủ key true, false"]
```

**3 ý phải nói:**

1. **`groupingBy`** = `GROUP BY` trong bộ nhớ, ra **`Map<K, List<T>>`**; mặc định `HashMap`, cần thứ tự key thì truyền `TreeMap::new` / `LinkedHashMap::new`.
2. **Downstream collector** quyết định mỗi nhóm thành gì: `counting()`, `summingLong()`, `mapping(f, toSet())`, `maxBy(...)`.
3. **`partitioningBy`** luôn có **đủ hai key `true`/`false`**; muốn giữ key của nhóm rỗng thì dùng **`filtering`** bên trong thay vì `filter` trước.

## 1. Nhóm cơ bản và downstream collector?

```java
Map<Status, List<Order>> byStatus = orders.stream()
    .collect(groupingBy(Order::status));                            // {PAID=[...], NEW=[...]}

Map<Status, Long> countByStatus = orders.stream()
    .collect(groupingBy(Order::status, counting()));                // {PAID=12, NEW=3}

Map<String, Set<String>> skillsByDept = employees.stream()
    .collect(groupingBy(Employee::dept, mapping(Employee::skill, toSet())));
```

Downstream hay dùng:
- **Đếm, tính toán**: `counting()`, `summingLong()`, `averagingDouble()`.
- **Chọn một phần tử**: `maxBy(comparator)` (trả `Optional`).
- **Biến đổi**: `mapping(f, toList())`, `filtering(p, ...)`, `flatMapping(...)` (Java 9+).

## 2. Nhóm nhiều cấp, giữ thứ tự key?

```java
Map<String, Map<Integer, List<Employee>>> byDeptThenAge = employees.stream()
    .collect(groupingBy(Employee::dept, groupingBy(Employee::age)));

Map<Integer, List<User>> byAgeSorted = users.stream()
    .collect(groupingBy(User::age, TreeMap::new, toList()));       // key đã sắp xếp
```

Mặc định map kết quả là `HashMap`, không đảm bảo thứ tự key.

## 3. `partitioningBy` khác `groupingBy(x -> bool)` ở đâu?

| Tiêu chí | `partitioningBy` | `groupingBy` với key boolean |
|---|---|---|
| Số key | luôn đủ `true` và `false` | chỉ key có phần tử |
| Nhóm rỗng | vẫn có, list rỗng | không có key |
| Ý đồ | rõ: chia đôi | chung chung |

```java
Map<Boolean, List<User>> parts = users.stream().collect(partitioningBy(User::isActive));
parts.get(false);   // không bao giờ null
```

## 4. `filter` trước hay `filtering` bên trong?

- **`filter(...)` trước `groupingBy`**: nhóm nào hết phần tử thì **mất luôn key**.
- **`groupingBy(k, filtering(p, toList()))`**: **giữ key** với list rỗng. Hợp với báo cáo cần đủ mọi trạng thái.

## Câu hỏi nối tiếp

- **Hàm phân loại trả `null` thì sao?** `NullPointerException` ("element cannot be mapped to a null key"); map `null` sang một giá trị mặc định trước.
- **Dữ liệu nằm trong DB thì có nên kéo lên rồi `groupingBy`?** Thường không: `GROUP BY` trong SQL chỉ trả vài dòng kết quả thay vì kéo cả triệu bản ghi qua mạng.
- **Parallel stream thì sao?** `groupingByConcurrent` gộp vào `ConcurrentHashMap`, nhanh hơn nhưng mất thứ tự phần tử trong nhóm.
- **Bẫy:** "`maxBy` trả thẳng phần tử." Nó trả `Optional`; dùng `collectingAndThen(maxBy(...), Optional::get)` khi chắc nhóm không rỗng.
