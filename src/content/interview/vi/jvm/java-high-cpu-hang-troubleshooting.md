---
title: "Service Java trên production lên 100% CPU hoặc treo không trả lời, bạn điều tra thế nào?"
level: senior
access: max
order: 370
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
    - "Lấy thread dump, tìm thread có `nid` 12345 để xem stack của nó"
  answer: 3
  why: "Thread dump ghi TID của OS trong `nid`: JDK 21+ ghi thập phân (`nid=12345`), JDK 17 trở xuống ghi hex (`nid=0x3039`); lấy vài lần cách nhau để thấy vòng lặp nóng. Restart trước sẽ mất bằng chứng."
  wrong:
    - "Restart xoá mất stack của thread đang nóng, tức mất bằng chứng; lấy thread dump trước rồi mới restart."
    - "Chưa có gì cho thấy GC là nguyên nhân; phải xem thread nóng đang chạy gì rồi mới quyết định chỉnh gì."
    - "Log `DEBUG` toàn bộ làm máy nặng thêm mà không chỉ ra dòng code đang quay; stack của thread thì chỉ ra ngay."
---

## Trả lời ngắn

Rút instance lỗi khỏi load balancer nhưng giữ nó chạy, lấy vài thread dump và GC log rồi mới restart. Treo mà CPU thấp thường do thread đang chờ.

```mermaid
flowchart TD
  S["CPU 100% hoặc treo"] --> K["Rút khỏi LB<br/>giữ một instance lỗi"]
  K --> E["Thu GC log,<br/>vài thread dump"]
  E --> Q{"CPU cao?"}
  Q -->|"Có"| T["top -H, tìm nid trong dump<br/>GC hay code?"]
  Q -->|"Thấp, treo"| B["Tìm BLOCKED,<br/>pool cạn, thiếu timeout"]
```



**3 ý phải nói:**

1. Bằng chứng trước, restart sau.
2. CPU cao: thread nóng nhất, rồi dump.
3. CPU thấp: tìm thread bị chặn, pool cạn.

## 1. CPU cao: tìm thread nóng bằng `top -H`

`top -H -p <pid>` tách CPU theo từng thread. Giả sử TID 12345 đứng đầu bảng:

1. Chạy `jcmd <pid> Thread.print` ba lần, cách nhau vài giây.
2. Tìm `nid=12345` trong từng dump. JDK 17 trở xuống ghi hex, `printf '%x' 12345` ra `3039`, nên tìm `nid=0x3039`.
3. Cả ba lần cùng một stack thì vòng lặp nóng nằm ở đó.

Nếu thread nóng tên là `GC Thread#0` hay tương tự thì chuyển sang xem bộ nhớ: đang leak, hoặc heap quá nhỏ. CPU rải đều ra nhiều thread thì đọc dump khó thấy, hãy chạy async-profiler hoặc JFR. Cả hai dùng được trên production.

## 2. CPU thấp mà app treo: tìm thread đang chờ

Toàn bộ thread Tomcat đang chờ một thứ gì đó. Dump cho biết chúng chờ ở đâu:

| Thấy trong dump | Nghĩa là |
|---|---|
| Nhiều thread `BLOCKED` cùng một lock | tranh lock, có thể deadlock |
| Thread chờ ở `HikariPool.getConnection` | hết connection DB |
| Thread `RUNNABLE` trong `NioSocketImpl.implRead` (JDK 12 trở xuống: `socketRead0`) | gọi mạng không có timeout |

Về lâu dài, đặt timeout cho mọi lời gọi mạng và tách pool cho từng service phía sau, để một service chậm không giữ hết thread.

## Câu hỏi nối tiếp

- **Vì sao lấy nhiều thread dump?** So sánh mới thấy stack lặp lại; một dump dễ hiểu sai.
- **Dùng virtual thread thì sao?** `jcmd <pid> Thread.dump_to_file -format=json`, vì `Thread.print` không liệt kê chúng.
- **Bẫy:** Restart ngay thì hệ thống sống lại, nhưng stack của thread kẹt cũng mất và lần sau bạn vẫn không biết vì sao. Dump ít nhất một instance trước đã.
