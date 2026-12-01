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

Stream pipeline gồm **nguồn**, các **thao tác trung gian** chỉ được ghi nhận, và **một thao tác kết thúc** mới thật sự chạy. Nhờ **tính lười**, phần tử chảy qua từng bước một và dừng sớm được.

```mermaid
flowchart TD
  S["Nguồn: orders.stream()"] --> F["filter, map, flatMap<br/>chỉ ghi nhận"]
  F --> T["Thao tác kết thúc<br/>toList, count"]
  T -->|"kích hoạt"| R["Từng phần tử<br/>đi hết pipeline"]
  R -->|"limit, findFirst"| D["Dừng sớm"]
```

**3 ý phải nói:**

1. **Thao tác trung gian lười**: chỉ khi có **thao tác kết thúc** pipeline mới chạy, các bước gộp thành **một lần duyệt**.
2. **Short-circuit** (`limit`, `findFirst`, `anyMatch`) dừng sớm; **stateful** (`sorted`, `distinct`) phải gom dữ liệu.
3. **`map` là 1 → 1**, **`flatMap` là 1 → 0..n rồi làm phẳng**; stream **chỉ dùng được một lần**.

## 1. Một pipeline trông thế nào?

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)          // trung gian
    .map(Order::customer)                  // 1 → 1
    .flatMap(c -> c.emails().stream())     // 1 → 0..n, làm phẳng
    .distinct()
    .limit(10)                             // short-circuit
    .toList();                             // kết thúc: lúc này mới chạy
```

## 2. Tính lười có lợi gì?

- **Không tạo collection trung gian**: mỗi phần tử đi hết pipeline rồi mới tới phần tử sau (trừ thao tác stateful như `sorted`, `distinct`).
- **Short-circuit** (dừng sớm): `findFirst`, `anyMatch`, `limit` dừng ngay khi đủ, nên chạy được với stream vô hạn (`Stream.iterate`).
- **Không có thao tác kết thúc thì không chạy gì**: `peek`/`map` không bao giờ được gọi, lỗi hay gặp khi debug.

## 3. `map` khác `flatMap` thế nào?

| Tiêu chí | `map` | `flatMap` |
|---|---|---|
| Mỗi phần tử thành | đúng 1 phần tử | một stream (0..n phần tử) |
| Kết quả | `Stream<R>` | stream đã làm phẳng |
| Ví dụ | `Order::customer` | mọi order line từ danh sách order |

`Optional.flatMap` cũng cùng ý: dùng khi getter trả `Optional`.

## 4. Stream khác Collection ở đâu?

- **Collection lưu dữ liệu**; **stream là một lần duyệt** dữ liệu.
- Stream **chỉ dùng được một lần**: gọi thao tác kết thúc thứ hai ném `IllegalStateException`.
- Cần duyệt lại thì tạo stream mới từ nguồn, hoặc giữ `Supplier<Stream<T>>`.

## Câu hỏi nối tiếp

- **Tạo stream từ đâu?** `list.stream()`, `Stream.of(a, b)`, `Arrays.stream(arr)`, `IntStream.range(0, n)`, `Files.lines(path)` (nhớ đóng bằng try-with-resources).
- **Chỉ cần biết "có hay không" thì sao?** Dùng `anyMatch`/`allMatch`/`noneMatch` thay cho `filter(...).count() > 0`: chúng dừng sớm. Lưu ý `allMatch` trên stream rỗng trả `true`.
- **Thao tác stateful là gì?** `sorted`, `distinct` phải gom dữ liệu, mất lợi thế streaming và tốn bộ nhớ.
- **`findFirst` khác `findAny`?** `findFirst` theo thứ tự gặp; `findAny` trả bất kỳ, nhanh hơn trên parallel stream khi không quan tâm thứ tự.
- **Side effect trong lambda có sao không?** Tránh sửa list bên ngoài trong `map`, nhất là khi chạy parallel.
- **`sorted().limit(10)` khác `limit(10).sorted()`?** Cái đầu lấy 10 phần tử nhỏ nhất (vẫn sắp cả stream); cái sau lấy 10 phần tử đầu rồi mới sắp.
- **Bẫy:** "Mỗi thao tác trung gian duyệt cả danh sách một lượt." Các bước được nối thành một lần duyệt.

::::deep[sorted, distinct, limit, skip: chi phí và bẫy]
| Thao tác | Loại | Chi phí |
|---|---|---|
| `sorted` | stateful, chặn | gom **toàn bộ** phần tử rồi mới sắp: O(n log n), O(n) bộ nhớ |
| `distinct` | stateful | giữ một `HashSet`, bỏ trùng theo `equals`/`hashCode` |
| `limit` | short-circuit | dừng ngay khi đủ n, chạy được với stream vô hạn |
| `skip` | nhẹ | vẫn phải duyệt qua n phần tử bị bỏ |

- `sorted` không bao giờ dừng sớm: `Stream.iterate(1, i -> i + 1).sorted().limit(3)` chạy mãi. Đặt `filter` trước `sorted`.
- Top 10 trong vài triệu phần tử: `PriorityQueue` kích thước 10 (O(n log k)) hoặc để DB `ORDER BY ... LIMIT 10`.
- `distinct()` theo `equals` của cả object; bỏ trùng theo một field thì `toMap(User::email, u -> u, (a, b) -> a, LinkedHashMap::new).values()`.
- Phân trang bằng `skip/limit` trên list lấy từ DB là sai chỗ: đã kéo hết dữ liệu về rồi mới cắt.
- Trên parallel stream có thứ tự, `limit`/`skip`/`distinct` tốn đồng bộ; `.unordered()` nếu không cần thứ tự.
::::
