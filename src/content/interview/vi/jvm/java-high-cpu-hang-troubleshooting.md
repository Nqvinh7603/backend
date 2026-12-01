---
title: "Service Java trên production lên 100% CPU hoặc treo không trả lời, bạn điều tra thế nào?"
level: senior
access: pro
order: 340
subtopic: production-troubleshooting
tags: [troubleshooting, thread-dump, cpu, production]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-outofmemoryerror-types-memory-leak, g1-vs-zgc-gc-tuning, tomcat-threads-connections-limits]
quiz:
  question: "Pod Java lên 100% CPU. `top -H -p <pid>` cho thấy thread TID 12345 nóng nhất. Bước tiếp theo hợp lý?"
  options:
    - "Restart pod ngay cho hết CPU, rồi mới đọc log để tìm lỗi"
    - "Tăng `-Xmx` để GC chạy ít đi và giảm tải cho CPU"
    - "Bật log `DEBUG` toàn bộ để tìm vòng lặp đang chạy"
    - "Lấy thread dump, tìm `nid=0x3039` để xem stack của thread đó"
  answer: 3
  why: "Thread dump ghi TID dạng hex trong `nid`, nên đổi 12345 thành `0x3039` để tìm đúng stack; lấy vài lần cách nhau để thấy vòng lặp nóng. Restart trước sẽ mất bằng chứng."
---

## Trả lời ngắn

Trước tiên **giảm tác động** và **giữ lại một instance lỗi**, rồi **thu bằng chứng trước khi mất**: GC log, vài thread dump cách nhau 5–10 giây, CPU theo từng thread. Phân loại: CPU cao do **GC** hay **code**; treo mà CPU thấp thường là **thread bị block**.

```mermaid
flowchart TD
  S["CPU 100% hoặc treo"] --> K["Rút khỏi LB<br/>giữ một instance lỗi"]
  K --> E["Thu GC log,<br/>vài thread dump"]
  E --> Q{"CPU cao?"}
  Q -->|"Có"| T["top -H, TID hex<br/>GC hay code?"]
  Q -->|"Thấp, treo"| B["Tìm BLOCKED,<br/>pool cạn, thiếu timeout"]
```

**3 ý phải nói:**

1. **Giảm tác động**, **giữ một instance lỗi**, lấy bằng chứng trước khi restart.
2. CPU cao: **`top -H`** → TID hex → **thread dump**; phân biệt **GC** hay **code**; profile bằng **async-profiler/JFR**.
3. Treo mà CPU thấp: tìm **`BLOCKED`**, **pool cạn**, socket **không timeout**; sửa gốc bằng timeout, bulkhead, circuit breaker.

## 1. CPU 100% thì làm gì?

1. **Tìm thread ngốn CPU**: `top -H -p <pid>`, đổi TID sang hex (`printf '%x' 12345`).
2. **Xem stack của nó**: `jcmd <pid> Thread.print > td1.txt`, tìm `nid=0x3039`. Lặp vài lần: cùng một stack là vòng lặp nóng.
3. **Nếu là thread GC** (`GC Thread`, `G1 Conc`): xem GC log, `jstat -gcutil <pid> 1000`. Old gen gần 100% và full GC liên tục là **vấn đề bộ nhớ** (leak hoặc heap nhỏ), không phải CPU.
4. **Profile thay vì đoán**: async-profiler (`asprof -d 30 -e cpu -f flame.html <pid>`) hoặc JFR, chạy được trên production với overhead thấp.

## 2. Thủ phạm CPU hay gặp là gì?

- **Regex backtracking** thảm hoạ.
- **`HashMap` dùng đồng thời** không đồng bộ (vòng lặp vô hạn ở JDK cũ).
- **Log quá nhiều**, serialize object khổng lồ.
- **Retry không backoff**.

## 3. Treo mà CPU thấp thì đọc dump thế nào?

| Dấu hiệu trong thread dump | Ý nghĩa |
|---|---|
| Nhiều thread `BLOCKED` trên cùng một monitor | lock contention; JVM tự in "Found one Java-level deadlock" nếu có deadlock |
| Thread request `WAITING` ở `HikariPool.getConnection` | cạn pool: transaction dài, leak connection, DB chậm |
| Thread `RUNNABLE` trong `socketRead` | gọi HTTP/DB không có timeout |
| Tomcat hết worker thread | request mới xếp hàng, health check cũng chết |

**Sửa gốc**: timeout cho mọi lời gọi mạng, bulkhead (pool riêng) cho từng downstream, circuit breaker.

## Câu hỏi nối tiếp

- **Vì sao phải lấy nhiều thread dump?** So sánh mới thấy stack lặp lại; một dump đơn lẻ dễ hiểu sai.
- **Ứng dụng dùng virtual thread thì sao?** `jcmd <pid> Thread.dump_to_file -format=json`, vì `Thread.print` không liệt kê chúng.
- **Làm sao đọc dump dễ hơn?** Đặt tên thread pool rõ ràng (`order-worker-%d`).
- **Bẫy:** "Restart ngay là giải pháp." Nó xoá bằng chứng; lấy dump trước, ít nhất trên một instance.
