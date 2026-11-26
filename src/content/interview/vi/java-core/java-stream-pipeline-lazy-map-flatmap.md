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

Một stream pipeline gồm nguồn, các thao tác trung gian (`filter`, `map`, `flatMap`, `sorted`) trả về stream mới và chỉ được ghi nhận, và một thao tác kết thúc (`collect`, `forEach`, `count`, `findFirst`) mới thực sự kích hoạt xử lý. Nhờ tính lười, phần tử chảy qua từng bước một và có thể dừng sớm (short-circuit). `map` biến mỗi phần tử thành đúng một phần tử; `flatMap` biến mỗi phần tử thành một stream rồi làm phẳng lại.

## Giải thích sâu

```java
List<String> emails = orders.stream()
    .filter(o -> o.total() > 100)          // trung gian
    .map(Order::customer)                  // 1 → 1
    .flatMap(c -> c.emails().stream())     // 1 → 0..n, làm phẳng
    .distinct()
    .limit(10)                             // short-circuit
    .toList();                             // kết thúc: lúc này mới chạy
```

### Lợi ích cụ thể của tính lười
- Không tạo collection trung gian giữa các bước, mỗi phần tử đi hết pipeline rồi mới tới phần tử sau (trừ thao tác stateful như `sorted`, `distinct`).
- Short-circuit: `findFirst`, `anyMatch`, `limit` dừng ngay khi đủ, nên làm việc được với stream vô hạn (`Stream.iterate`).
- Không có thao tác kết thúc thì `peek`/`map` không bao giờ chạy, lỗi hay gặp khi debug.

### Stream khác Collection
Collection lưu dữ liệu; stream là một lần duyệt dữ liệu. Stream chỉ dùng được một lần: gọi thao tác kết thúc thứ hai ném `IllegalStateException`. Cần duyệt lại thì tạo stream mới từ nguồn (hoặc giữ `Supplier<Stream<T>>`).

`findFirst` trả phần tử đầu theo thứ tự gặp; `findAny` có thể trả bất kỳ phần tử nào, nhanh hơn trên parallel stream khi bạn không quan tâm thứ tự.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ví dụ `flatMap` thực tế: lấy mọi order line từ danh sách order, hoặc `Optional.flatMap` khi getter trả `Optional`.
- Nối tiếp: "Thao tác stateful là gì?" → `sorted`, `distinct` phải gom dữ liệu, mất lợi thế streaming và tốn bộ nhớ.
- Tránh side effect trong lambda (sửa list bên ngoài trong `map`), đặc biệt khi chạy parallel.
- **Hiểu lầm thường gặp:** mỗi thao tác trung gian duyệt toàn bộ danh sách một lượt. Thực tế các bước được nối thành một lần duyệt.
