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

**Intermediate operation** (`filter`, `map`) chỉ được ghi nhận; **terminal operation** (`toList`, `count`) mới chạy cả pipeline. Đó là **lazy evaluation**.

```mermaid
flowchart TD
  S["Source: orders.stream()"] --> F["Intermediate: filter, map, flatMap<br/>chỉ ghi nhận"]
  F --> T["Terminal: toList, count"]
  T -->|"chạy pipeline"| R["Từng phần tử<br/>đi qua hết các bước"]
  R -->|"limit, findFirst"| D["Short-circuit: dừng sớm"]
```

**3 ý phải nói:**

1. Không có terminal operation thì không có gì chạy.
2. `map`: 1 ra 1; `flatMap`: 1 ra nhiều rồi flatten.
3. Stream chỉ duyệt được một lần.

## 1. Một pipeline trông thế nào?

Giống dây chuyền nhà máy: chỉ chạy khi bấm nút cuối (terminal operation), và từng phần tử đi hết các bước rồi mới tới phần tử sau.

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)
    .map(Order::customer)                // 1 → 1
    .flatMap(c -> c.emails().stream())   // 1 → nhiều, flatten
    .limit(10)                           // đủ 10 thì dừng
    .toList();                           // terminal: lúc này mới chạy
```

## 2. Lazy evaluation có lợi gì?

- Không tạo list tạm cho mỗi bước.
- `limit`, `findFirst`, `anyMatch` là short-circuit: đủ kết quả là dừng.
- `sorted` là ngoại lệ: phải đọc hết dữ liệu trước. `distinct` chỉ nhớ các phần tử đã gặp.

## 3. Stream khác Collection ở đâu?

| | Collection | Stream |
|---|---|---|
| Là gì | nơi chứa dữ liệu | một lượt xử lý dữ liệu |
| Dùng lại | được | không, gọi lần hai ném `IllegalStateException` |

## Câu hỏi nối tiếp

- **Chỉ cần biết "có hay không"?** Dùng `anyMatch` (short-circuit) thay cho `filter(...).count() > 0`.
- **Đọc file bằng `Files.lines` cần lưu ý gì?** Phải đóng bằng try-with-resources.
- **Bẫy:** "Mỗi bước duyệt cả list một lượt." Sai: các bước được gộp lại, dữ liệu chỉ được duyệt một lần.
