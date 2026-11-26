---
title: "Service Java trên production lên 100% CPU hoặc treo không trả lời, bạn điều tra thế nào?"
level: senior
access: pro
order: 100
tags: [troubleshooting, thread-dump, cpu, production]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-outofmemoryerror-types-memory-leak, g1-vs-zgc-gc-tuning, tomcat-threads-connections-limits]
---

## Trả lời ngắn

Trước tiên giảm tác động (rút instance khỏi load balancer, giữ lại một instance lỗi để điều tra thay vì restart hết), rồi thu bằng chứng trước khi mất: GC log, vài thread dump cách nhau 5–10 giây, CPU theo từng thread. Phân loại nhanh: CPU cao do GC (heap gần đầy, GC liên tục) hay do code ứng dụng (vòng lặp, regex, serialize); treo mà CPU thấp thường là thread bị block: deadlock, cạn connection pool, chờ downstream không có timeout.

## Giải thích sâu

### CPU 100%
1. `top -H -p <pid>` tìm thread ngốn CPU, đổi TID sang hex (`printf '%x' 12345`).
2. `jcmd <pid> Thread.print > td1.txt`, tìm `nid=0x3039` để thấy stack của thread đó. Lặp lại vài lần: cùng một stack nghĩa là vòng lặp nóng.
3. Nếu là thread `GC Thread`/`G1 Conc`: xem GC log, `jstat -gcutil <pid> 1000`; old gen gần 100% và full GC liên tục là vấn đề bộ nhớ (leak hoặc heap quá nhỏ), không phải CPU.
4. Profile đáng tin hơn đoán: async-profiler (`asprof -d 30 -e cpu -f flame.html <pid>`) hoặc JFR, có thể chạy trên production với overhead thấp.

Thủ phạm hay gặp: regex backtracking thảm hoạ, `HashMap` dùng đồng thời không đồng bộ (vòng lặp vô hạn ở JDK cũ), log quá nhiều, serialize object khổng lồ, retry không backoff.

### Treo, CPU thấp
- Thread dump: nhiều thread `BLOCKED` trên cùng một monitor → lock contention; JVM tự in "Found one Java-level deadlock".
- Thread request `WAITING` ở `HikariPool.getConnection` → cạn pool (transaction dài, leak connection, downstream DB chậm).
- Thread `RUNNABLE` trong `socketRead` → gọi HTTP/DB không có timeout.
- Tomcat hết worker thread: mọi request mới xếp hàng, health check cũng chết.

Sửa gốc: đặt timeout cho mọi lời gọi mạng, bulkhead/pool riêng cho downstream, circuit breaker.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: thread dump nhiều lần mới so sánh được; một dump đơn lẻ dễ gây hiểu sai.
- Với virtual thread dùng `jcmd <pid> Thread.dump_to_file -format=json` vì `Thread.print` không liệt kê chúng.
- Đặt tên thread pool rõ ràng (`order-worker-%d`) để đọc dump dễ hơn.
- **Hiểu lầm thường gặp:** restart ngay là giải pháp. Nó xoá mất bằng chứng; hãy lấy dump trước, ít nhất trên một instance.
