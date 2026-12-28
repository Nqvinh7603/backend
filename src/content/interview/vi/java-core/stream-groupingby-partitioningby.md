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

`groupingBy` chia phần tử theo key, như `GROUP BY` trong SQL. `partitioningBy` chia đôi theo điều kiện. Downstream collector là tham số quyết định mỗi nhóm thành gì.

```mermaid
flowchart TD
  O["orders.stream()"] -->|"groupingBy(status)"| G["status → List of Order"]
  G -->|"downstream counting()"| C["status → Long"]
  G -->|"downstream mapping(...)"| S["status → Set tên"]
  O -->|"partitioningBy(isPaid)"| P["luôn đủ key true, false"]
```

**3 ý phải nói:**

1. Kết quả mặc định là `Map<Key, List<T>>`.
2. Thêm `counting()` thì mỗi nhóm thành một số.
3. `partitioningBy` luôn có đủ `true` và `false`.

## 1. Đếm theo nhóm với `groupingBy` và `counting`

Dòng đầu trong code trả về hai list, một cho `PAID`, một cho `NEW`. Màn hình thống kê chỉ cần con số, nên dòng sau thêm `counting()` làm downstream collector và list của mỗi nhóm được thay bằng một `Long`.

```java
Map<Status, List<Order>> byStatus = orders.stream()
    .collect(groupingBy(Order::status));            // {PAID=[...], NEW=[...]}
Map<Status, Long> counts = orders.stream()
    .collect(groupingBy(Order::status, counting())); // {PAID=12, NEW=3}
```

Muốn lấy tên khách của từng nhóm thì thay bằng `mapping(Order::customerName, toSet())`. Cần key theo thứ tự thì chèn `TreeMap::new` vào giữa: `groupingBy(Order::status, TreeMap::new, counting())`.

## 2. `partitioningBy` luôn có đủ key `true` và `false`

Giả sử mọi user đều active. Với `groupingBy(User::isActive)`, map chỉ có key `true`, và `get(false)` trả `null`. Với `partitioningBy` thì key `false` vẫn có, kèm một list rỗng.

```java
Map<Boolean, List<User>> parts = users.stream().collect(partitioningBy(User::isActive));
parts.get(false); // không bao giờ null
```

Điều kiện đúng/sai thì cứ chọn `partitioningBy`, khỏi phải kiểm `null`.

## 3. Dùng `filtering` để không mất nhóm rỗng

Bạn `filter` các đơn trên 1000 rồi mới nhóm. Trạng thái nào không có đơn lớn sẽ biến mất khỏi map, và báo cáo thiếu một dòng. Muốn giữ lại thì lọc bên trong nhóm: `groupingBy(k, filtering(p, toList()))`, có từ Java 9.

## Câu hỏi nối tiếp

- **Dữ liệu nằm trong database thì sao?** Dùng `GROUP BY` trong SQL, đừng kéo cả triệu dòng lên để nhóm.
- **`maxBy` làm downstream trả về gì?** Một `Optional` cho mỗi nhóm, phải mở ra mới có phần tử.
- **Bẫy:** Hàm phân nhóm trả `null` cho một phần tử là cả lệnh `collect` ném `NullPointerException`. Đổi `null` thành giá trị mặc định trước.
