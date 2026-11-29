Sau một sự cố, bạn cần độ trễ theo endpoint từ access log. Mỗi dòng stdin là một request `METHOD PATH STATUS LATENCY_MS` (STATUS 100–599, 0 ≤ LATENCY_MS ≤ 600.000), tối đa 5000 dòng.

- Endpoint là `METHOD` cộng đường dẫn đã chuẩn hoá: bỏ phần từ `?` trở đi, mỗi đoạn chỉ gồm chữ số thay bằng `{id}`. `GET /orders/123?page=2` thuộc `GET /orders/{id}`.
- Phân vị theo nearest-rank: sắp N độ trễ tăng dần, phân vị p là phần tử thứ `ceil(p · N / 100)` (đếm từ 1).
- Lỗi là request có STATUS ≥ 500.

In mỗi endpoint một dòng `METHOD PATH count=N p50=A p95=B p99=C errors=E`, theo thứ tự chuỗi `METHOD PATH` tăng dần.

Viết `normalize` và `percentile`; phần đọc và in đã có sẵn.
