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

`Collectors.toMap(key, value)` ném `IllegalStateException: Duplicate key` khi hai phần tử trùng key. Muốn chấp nhận trùng thì truyền thêm hàm gộp ở tham số thứ ba.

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

## 1. `toMap` ném `Duplicate key` khi hai user trùng email

Code gom user theo email chạy ổn ở máy dev, lên production thì ném `IllegalStateException: Duplicate key an@example.com`. `toMap` hai tham số không tự chọn giữ ai, nên phải nói rõ bằng hàm gộp:

```java
Map<String, User> byEmail = users.stream()
    .collect(Collectors.toMap(User::email, u -> u,
             (a, b) -> a,              // trùng thì giữ bản đầu
             LinkedHashMap::new));     // giữ đúng thứ tự
```

Trước khi thêm `(a, b) -> a`, hỏi xem email có được phép trùng không. Nếu không thì cứ để nó ném lỗi, vì hàm gộp sẽ giấu dữ liệu sai. Muốn giữ cả hai user thì dùng `groupingBy(User::email)`, mỗi key có một `List`.

## 2. `reduce` để tính tổng, `collect` để gom phần tử

```java
BigDecimal total = orders.stream()
    .map(Order::amount)
    .reduce(BigDecimal.ZERO, BigDecimal::add); // tổng; rỗng thì ra 0
```

`reduce` lấy hai giá trị, trả ra một giá trị mới, cứ thế tới hết. Đem nó đi gom list thì mỗi bước phải tạo một list mới, còn sửa thẳng list cũ thì chạy song song sẽ sai. Việc gom vào list, map hay nối chuỗi là của `collect`, vì nó đổ dần vào một container có thể sửa.

## 3. `Stream.toList()` trả list không `add` được

Đổi hàng loạt `collect(Collectors.toList())` sang `toList()` cho gọn thì code nào đang `add` vào kết quả sẽ ném `UnsupportedOperationException`. Mặc định chọn `toList()`; cần sửa list thì ghi rõ `Collectors.toCollection(ArrayList::new)`.

## Câu hỏi nối tiếp

- **Value `null` trong `toMap` thì sao?** Ném `NullPointerException`, có hàm gộp cũng vậy. Lọc bỏ hoặc thay bằng giá trị mặc định trước.
- **`reduce` không có giá trị đầu thì trả gì?** Trả `Optional`, vì stream có thể rỗng.
- **Bẫy:** Dựa vào việc `Collectors.toList()` trả `ArrayList`. Tài liệu không hứa kiểu cụ thể hay việc sửa được, chỉ bản hiện tại là vậy.
