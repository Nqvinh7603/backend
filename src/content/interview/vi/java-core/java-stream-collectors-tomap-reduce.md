---
title: "Collectors.toMap gặp key trùng thì sao? reduce và collect, toList() khác nhau thế nào?"
level: mid
access: pro
order: 760
subtopic: lambda-streams
tags: [stream, collectors]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, parallel-stream-and-stream-performance]
quiz:
  question: "`users.stream().collect(Collectors.toMap(User::email, u -> u))` mà có hai user trùng email. Chuyện gì xảy ra?"
  options:
    - "Ném `IllegalStateException`, trừ khi truyền hàm merge"
    - "Giữ phần tử sau cùng, vì bên trong ghi đè như `Map.put`"
    - "Giữ phần tử đầu tiên, bỏ qua bản trùng"
    - "Gom các phần tử trùng key vào một `List` cho key đó"
  answer: 0
  why: "`toMap` hai tham số không tự xử lý key trùng mà ném exception. Truyền tham số thứ ba, ví dụ `(a, b) -> a`; muốn gom thành list thì dùng `groupingBy`."
---

## Trả lời ngắn

`Collectors.toMap(k, v)` **ném `IllegalStateException: Duplicate key`** khi hai phần tử cùng key; truyền **hàm merge** để xử lý. **`reduce` gộp giá trị bất biến**, **`collect` gộp vào container mutable**.

```mermaid
flowchart TD
  Q["Mỗi key mấy phần tử?"] -->|"đúng một"| T["toMap(k, v)"]
  T -->|"lỡ trùng key"| X["IllegalStateException"]
  Q -->|"có thể trùng"| M["toMap(k, v, merge)"]
  Q -->|"nhiều"| G["groupingBy + downstream"]
```

**3 ý phải nói:**

1. `toMap` **ném khi trùng key**: truyền **merge function** (tham số 3), loại map ở tham số 4 (`LinkedHashMap::new` để giữ thứ tự).
2. **`reduce`** cho giá trị bất biến (tổng, max), identity phải trung hoà; **`collect`** cho container mutable (list, map, nối chuỗi).
3. **`Stream.toList()`** trả list **không sửa được**; `Collectors.toList()` hiện là `ArrayList` sửa được, nên đổi hàng loạt phải rà code.

## 1. Key trùng trong `toMap` thì xử lý sao?

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a.updatedAt().isAfter(b.updatedAt()) ? a : b,  // merge: giữ bản mới
             LinkedHashMap::new));                                     // chọn loại map, giữ thứ tự
```

- **Tham số 3**: hàm merge khi trùng key.
- **Tham số 4**: loại map; mặc định là `HashMap`, không đảm bảo thứ tự.
- **Value `null`**: `toMap` ném `NullPointerException` (bên trong dùng `Map.merge`).

## 2. Nhiều phần tử mỗi key thì dùng gì?

```java
Map<Status, List<Order>> grouped = orders.stream()
    .collect(Collectors.groupingBy(Order::status));
Map<Status, Long> counts = orders.stream()
    .collect(Collectors.groupingBy(Order::status, Collectors.counting()));
```

Downstream collector hay dùng: `counting()`, `mapping()`, `summingLong()`.

## 3. `reduce` hay `collect`?

```java
BigDecimal total = orders.stream().map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add);   // reduce: giá trị bất biến

Optional<Order> biggest = orders.stream()
    .reduce((a, b) -> a.amount().compareTo(b.amount()) >= 0 ? a : b);  // không identity: trả Optional
```

- **Có identity** (`ZERO`): stream rỗng trả identity. **Không identity**: trả `Optional`.
- Dạng ba tham số `reduce(identity, accumulator, combiner)` cho kiểu kết quả khác kiểu phần tử, nhưng thường `map(...).reduce(...)` hoặc `collect` dễ đọc hơn.
- Identity phải **trung hoà** (`0` cho cộng, `1` cho nhân). `reduce(10, Integer::sum)` trên parallel stream cộng 10 cho **mỗi** phần chia, kết quả sai.

| Tiêu chí | `reduce` | `collect` |
|---|---|---|
| Gộp vào | một giá trị bất biến | container mutable |
| Hợp với | tổng, max, phép gộp kết hợp được | list, map, nối chuỗi |
| Nối chuỗi / thêm vào list | O(n²), tạo object mới mỗi bước | `joining()`, `toList()` |

## 4. Đổi hàng loạt `collect(toList())` sang `toList()` có an toàn?

Không hoàn toàn.

| Tiêu chí | `Stream.toList()` (Java 16) | `Collectors.toList()` |
|---|---|---|
| Sửa được | Không (`UnsupportedOperationException`) | Hiện là `ArrayList`, sửa được |
| Phần tử `null` | Cho phép (khác `List.copyOf`) | Cho phép |

Code nào sửa list sau đó sẽ hỏng lúc chạy. Rà chỗ dùng hoặc chạy test trước khi thay.

## Câu hỏi nối tiếp

- **Chọn merge function thế nào?** Hỏi lại "key trùng là lỗi dữ liệu hay hợp lệ?"; đôi khi ném exception mới là đúng.
- **Muốn giữ thứ tự trong map?** Truyền `LinkedHashMap::new` ở tham số thứ tư.
- **Bẫy:** "`Collectors.toList()` luôn trả `ArrayList`." Spec không cam kết kiểu, chỉ triển khai hiện tại là vậy.
