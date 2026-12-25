---
title: "Collectors.toMap gặp key trùng thì sao? reduce và collect, toList() khác nhau thế nào?"
level: mid
access: pro
order: 760
subtopic: lambda-streams
tier: extended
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
  wrong:
    - "`toMap` hai tham số không ghi đè lặng lẽ; muốn giữ phần tử sau thì truyền `(a, b) -> b`."
    - "Không có chuyện tự bỏ qua bản trùng; muốn giữ phần tử đầu thì truyền `(a, b) -> a`."
    - "Đó là việc của `groupingBy`; `toMap` giữ đúng một value cho mỗi key."
---

## Trả lời ngắn

`Collectors.toMap(key, value)` **ném lỗi `Duplicate key`** khi hai phần tử trùng key; muốn xử lý thì truyền thêm **hàm gộp** (tham số thứ ba).

```mermaid
flowchart TD
  Q["Mỗi key mấy phần tử?"] -->|"đúng một"| T["toMap(k, v)"]
  T -->|"lỡ trùng key"| X["IllegalStateException"]
  Q -->|"có thể trùng"| M["toMap(k, v, merge)"]
  Q -->|"nhiều"| G["groupingBy + downstream"]
```

**3 ý phải nói:**

1. Mỗi key nhiều phần tử thì dùng `groupingBy`.
2. `reduce` gộp thành một giá trị, như tổng tiền.
3. `Stream.toList()` trả list không sửa được.

## 1. Key trùng trong `toMap` thì xử lý sao?

Giống danh bạ: hai người trùng số điện thoại thì phải quyết định giữ ai.

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a,              // trùng thì giữ bản đầu
             LinkedHashMap::new));     // giữ đúng thứ tự
```

## 2. `reduce` dùng khi nào?

```java
BigDecimal total = orders.stream()
    .map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add); // tổng; rỗng thì ra 0
```

Gom vào list, map hay nối chuỗi thì dùng `collect` (`toList()`, `joining()`), không dùng `reduce`.

## 3. `toList()` khác `Collectors.toList()` ở đâu?

| | `Stream.toList()` | `Collectors.toList()` |
|---|---|---|
| Sửa được | Không | Hiện là có |

Đổi hàng loạt sang `toList()` có thể làm hỏng code đang `add` vào list kết quả.

## Câu hỏi nối tiếp

- **Key trùng là lỗi hay bình thường?** Hỏi lại nghiệp vụ; đôi khi ném lỗi mới đúng.
- **Value `null` trong `toMap` thì sao?** Ném `NullPointerException`; lọc bỏ hoặc thay bằng giá trị mặc định trước.
- **Bẫy:** "`Collectors.toList()` luôn trả `ArrayList`." Spec không hứa kiểu cụ thể, chỉ bản hiện tại là vậy.
