Sau một sự cố, bạn cần p50/p95/p99 latency theo endpoint từ 5000 dòng access log.

**Yêu cầu**

Viết `normalize` và `percentile`; phần đọc và in đã có sẵn.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là một request `METHOD PATH STATUS LATENCY_MS`.
- Đầu ra: mỗi endpoint một dòng `METHOD PATH count=N p50=A p95=B p99=C errors=E`, theo thứ tự chuỗi `METHOD PATH` tăng dần.
- Endpoint là `METHOD` cộng đường dẫn đã chuẩn hoá: bỏ phần từ `?` trở đi, mỗi đoạn chỉ gồm chữ số thay bằng `{id}`. `GET /orders/123?page=2` thuộc `GET /orders/{id}`.
- Percentile nearest-rank: sắp N latency tăng dần, percentile p là phần tử thứ `ceil(p · N / 100)` (đếm từ 1).
- Lỗi là request có STATUS ≥ 500.

**Giới hạn**

- Tối đa 5000 dòng; 100 ≤ STATUS ≤ 599; 0 ≤ LATENCY_MS ≤ 600.000.
