---
title: "Stream hoạt động thế nào: thao tác trung gian, kết thúc, tính lười và map khác flatMap ra sao?"
level: junior
access: free
order: 720
subtopic: lambda-streams
tags: [stream, lambda]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-collectors-tomap-reduce, heap-priorityqueue-top-k]
quiz:
  question: "`Stream.of(1, 2, 3).map(x -> { System.out.println(x); return x; });` (không có gì phía sau) in ra gì?"
  options:
    - "In `1 2 3`, vì `map` chạy ngay trên từng phần tử"
    - "In `1` rồi dừng, chờ thao tác kết thúc"
    - "Không in gì: không có thao tác kết thúc nên pipeline không chạy"
    - "Ném `IllegalStateException` vì thiếu thao tác kết thúc"
  answer: 2
  why: "Thao tác trung gian như `map` là lười, chỉ được ghi nhận. Phải có thao tác kết thúc (`toList`, `forEach`...) thì phần tử mới chảy qua pipeline."
---

## Trả lời ngắn

Stream gồm **nguồn**, các bước **trung gian** (`filter`, `map`) chỉ được ghi nhận, và **một bước kết thúc** (`toList`, `count`) mới thật sự chạy. Đó là **tính lười**.

```mermaid
flowchart TD
  S["Nguồn: orders.stream()"] --> F["filter, map, flatMap<br/>chỉ ghi nhận"]
  F --> T["Thao tác kết thúc<br/>toList, count"]
  T -->|"kích hoạt"| R["Từng phần tử<br/>đi hết pipeline"]
  R -->|"limit, findFirst"| D["Dừng sớm"]
```












**3 ý phải nói:**

1. Không có bước kết thúc thì không chạy gì.
2. `map`: 1 thành 1; `flatMap`: 1 thành nhiều.
3. Stream chỉ dùng được một lần.

## 1. Một pipeline trông thế nào?

Giống dây chuyền nhà máy: chỉ chạy khi có người bấm nút cuối, và từng sản phẩm đi hết dây chuyền rồi mới tới sản phẩm sau.

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)
    .map(Order::customer)                // 1 → 1
    .flatMap(c -> c.emails().stream())   // 1 → nhiều, làm phẳng
    .limit(10)                           // đủ 10 thì dừng
    .toList();                           // lúc này mới chạy
```

## 2. Tính lười có lợi gì?

- Không tạo danh sách trung gian cho mỗi bước.
- `limit`, `findFirst`, `anyMatch` dừng sớm khi đủ.
- `sorted`, `distinct` là ngoại lệ: phải gom hết dữ liệu trước.

## 3. Stream khác Collection ở đâu?

| | Collection | Stream |
|---|---|---|
| Là gì | nơi chứa dữ liệu | một lần duyệt dữ liệu |
| Dùng lại | được | không, gọi lần hai ném `IllegalStateException` |

## Câu hỏi nối tiếp

- **Chỉ cần biết "có hay không"?** Dùng `anyMatch`, dừng sớm, thay cho `filter(...).count() > 0`.
- **Đọc file bằng `Files.lines` cần lưu ý gì?** Phải đóng bằng try-with-resources.
- **Bẫy:** "Mỗi bước duyệt cả danh sách một lượt." Các bước được nối lại thành một lần duyệt.
