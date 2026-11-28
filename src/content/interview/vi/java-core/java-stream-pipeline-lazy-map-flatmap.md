---
title: "Stream hoạt động thế nào: thao tác trung gian, kết thúc, tính lười và map khác flatMap ra sao?"
level: junior
access: free
order: 1020
tags: [stream, lambda]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-collectors-tomap-reduce]
---

## Trả lời ngắn

Stream pipeline gồm **nguồn**, các **thao tác trung gian** (`filter`, `map`, `flatMap`) chỉ được ghi nhận, và **một thao tác kết thúc** (`collect`, `forEach`, `count`) **mới thật sự chạy**. Nhờ **tính lười** (lazy), phần tử chảy qua từng bước một và dừng sớm được. **`map` là 1 → 1**; **`flatMap` là 1 → nhiều rồi làm phẳng**.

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

## Tóm tắt

- Nguồn → trung gian (lười) → kết thúc (kích hoạt).
- Các bước nối thành một lần duyệt; dừng sớm được.
- `map` 1 → 1, `flatMap` 1 → n rồi làm phẳng.
- Stream dùng một lần.

## Câu hỏi nối tiếp

- **Tạo stream từ đâu?** `list.stream()`, `Stream.of(a, b)`, `Arrays.stream(arr)`, `IntStream.range(0, n)`, `Files.lines(path)` (nhớ đóng bằng try-with-resources).
- **Chỉ cần biết "có hay không" thì sao?** Dùng `anyMatch`/`allMatch`/`noneMatch` thay cho `filter(...).count() > 0`: chúng dừng sớm. Lưu ý `allMatch` trên stream rỗng trả `true`.
- **Thao tác stateful là gì?** `sorted`, `distinct` phải gom dữ liệu, mất lợi thế streaming và tốn bộ nhớ.
- **`findFirst` khác `findAny`?** `findFirst` theo thứ tự gặp; `findAny` trả bất kỳ, nhanh hơn trên parallel stream khi không quan tâm thứ tự.
- **Side effect trong lambda có sao không?** Tránh sửa list bên ngoài trong `map`, nhất là khi chạy parallel.
- **Bẫy:** "Mỗi thao tác trung gian duyệt cả danh sách một lượt." Các bước được nối thành một lần duyệt.
