# Lệnh gọi HTTP blocking chạy trên common pool của cả JVM

`parallelStream()` chạy trên `ForkJoinPool.commonPool()`, có số thread bằng số core trừ 1 và dùng chung cho cả JVM. Mỗi task ở đây bị chặn 40 ms chờ service tỷ giá. Pod 2 vCPU thì pool chỉ có một thread, export được tối đa hai lệnh gọi cùng lúc (thread đó cộng thread gọi), không phải gấp 8 như trên laptop. Trong lúc chạy, mọi thứ khác dùng common pool (parallel stream khác, `CompletableFuture.supplyAsync` không truyền executor) phải chờ.

Sửa: chạy I/O blocking trên executor có kích thước phù hợp, như pool 16 thread hoặc virtual thread, với `CompletableFuture.supplyAsync(..., fxExecutor)` và timeout. Tốt hơn: lấy tỷ giá một lần cho mỗi cặp tiền tệ và ngày, vài trăm lần tra mỗi tháng thay vì mỗi hoá đơn một lần.
