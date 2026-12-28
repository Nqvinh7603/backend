---
title: "Stream hoạt động thế nào: intermediate và terminal operation, lazy evaluation, map khác flatMap ra sao?"
level: junior
access: pro
order: 720
subtopic: lambda-streams
tags: [stream, lambda]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-collectors-tomap-reduce, heap-priorityqueue-top-k]
quiz:
  question: "`Stream.of(1, 2, 3).map(x -> { System.out.println(x); return x; });` (không có gì phía sau) in ra gì?"
  options:
    - "In `1 2 3`, vì `map` chạy ngay trên từng phần tử"
    - "In `1` rồi dừng, chờ terminal operation"
    - "Không in gì: thiếu terminal operation nên pipeline không chạy"
    - "Ném `IllegalStateException` vì thiếu terminal operation"
  answer: 2
  why: "Intermediate operation như `map` là lazy: chỉ được ghi nhận, chưa chạy. Phải có terminal operation (`toList`, `forEach`...) thì phần tử mới chạy qua pipeline."
  wrong:
    - "`map` chỉ ghi nhận bước xử lý vào pipeline; chưa có phần tử nào đi qua lambda."
    - "Pipeline không chạy dở chừng: chưa có terminal operation thì không phần tử nào được xử lý."
    - "Stream chưa có terminal operation vẫn hợp lệ. `IllegalStateException` là lỗi khi dùng lại một stream đã dùng."
---

## Trả lời ngắn

`filter`, `map` là intermediate operation, chỉ được ghi lại. Tới terminal operation như `toList` thì cả pipeline mới chạy, gọi là lazy evaluation.

```mermaid
flowchart TD
  S["Source: orders.stream()"] --> F["Intermediate: filter, map, flatMap<br/>chỉ ghi nhận"]
  F --> T["Terminal: toList, count"]
  T -->|"chạy pipeline"| R["Từng phần tử<br/>đi qua hết các bước"]
  R -->|"limit, findFirst"| D["Short-circuit: dừng sớm"]
```

**3 ý phải nói:**

1. Không có terminal operation thì không có gì chạy.
2. `map`: 1 ra 1; `flatMap`: 1 ra nhiều rồi trải phẳng.
3. Stream chỉ duyệt được một lần.

## 1. Từng phần tử đi qua `filter`, `map`, `flatMap`

Ví dụ lấy 10 email từ đơn trên 100. Đơn đầu tiên có total 50 nên dừng ở `filter`. Đơn thứ hai 150 thì đi tiếp: `map` lấy ra khách hàng, `flatMap` lấy ra các email của khách đó. Xong đơn này mới tới đơn sau, và đủ 10 email thì các đơn còn lại không bị đụng tới.

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)
    .map(Order::customer)                // 1 → 1
    .flatMap(c -> c.emails().stream())   // 1 → nhiều, trải phẳng
    .limit(10)                           // đủ 10 thì dừng
    .toList();                           // terminal: lúc này mới chạy
```

Nếu dùng `map` ở bước email, bạn nhận về các list lồng trong stream. `flatMap` gộp chúng thành một dòng email duy nhất.

## 2. Lazy evaluation: chỉ chạy khi có terminal operation

Bỏ `toList()` thì không lỗi, không log, vì các bước chỉ được ghi lại. Nhờ chờ như vậy mà Java không phải tạo list tạm sau mỗi bước, và `limit`, `findFirst`, `anyMatch` dừng được sớm.

Riêng `sorted` phải gom hết dữ liệu rồi mới đưa ra phần tử đầu tiên, nên đặt nó trước `limit` thì vẫn đọc cả nguồn. `distinct` nhẹ hơn, chỉ nhớ những phần tử đã gặp.

## 3. Mỗi stream chỉ dùng được một lần

Stream là một lượt đi qua dữ liệu, dùng lại lần hai sẽ ném `IllegalStateException`. Cần duyệt lại thì gọi `orders.stream()` lần nữa, hoặc giữ kết quả trong một `List`. Đừng cất stream vào field.

## Câu hỏi nối tiếp

- **Chỉ cần biết "có hay không"?** Dùng `anyMatch`, nó dừng ở phần tử khớp đầu tiên, còn `filter(...).count() > 0` phải đếm hết.
- **Đọc file bằng `Files.lines` cần lưu ý gì?** Đóng bằng try-with-resources, nếu không file vẫn mở.
- **Bẫy:** Nhiều người tưởng ba bước là ba lần duyệt list nên gộp hết vào một lambda khó đọc. Dữ liệu chỉ được duyệt một lượt.
