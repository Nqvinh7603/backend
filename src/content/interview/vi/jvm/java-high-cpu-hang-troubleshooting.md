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
    - "Chưa có gì cho thấy GC là thủ phạm; phải xem thread nóng đang chạy gì rồi mới quyết định chỉnh gì."
    - "Log `DEBUG` toàn bộ làm máy nặng thêm mà không chỉ ra dòng code đang quay; stack của thread thì chỉ ra ngay."
---

## Trả lời ngắn

**Giảm tác động**, **giữ một instance lỗi**, rồi **lấy bằng chứng trước khi restart**: vài thread dump, GC log, CPU từng thread. Treo mà CPU thấp thường là **thread đang chờ**.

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

## 1. CPU 100% thì làm gì?

Giống bắt bệnh: tìm chỗ đau nhất (thread ngốn CPU), rồi chụp phim (thread dump) vài lần để chắc chắn.

1. `top -H -p <pid>` tìm thread nóng nhất, ví dụ TID 12345.
2. `jcmd <pid> Thread.print`, tìm `nid=12345` (JDK 17 trở xuống ghi hex: `printf '%x' 12345` ra `nid=0x3039`); lấy vài lần, cùng một stack là vòng lặp nóng.
3. Thread nóng là thread GC: vấn đề **bộ nhớ** (leak, heap nhỏ), không phải code.
4. Đo thay vì đoán: async-profiler hoặc JFR, chạy được trên production.

## 2. Treo mà CPU thấp thì đọc dump thế nào?

| Thấy trong dump | Nghĩa là |
|---|---|
| Nhiều thread `BLOCKED` cùng một lock | tranh lock, có thể deadlock |
| Thread chờ ở `HikariPool.getConnection` | hết connection DB |
| Thread `RUNNABLE` trong `socketRead` | gọi mạng không có timeout |

Sửa gốc: timeout cho mọi lời gọi mạng, pool riêng cho từng service phía sau.

## Câu hỏi nối tiếp

- **Vì sao lấy nhiều thread dump?** So sánh mới thấy stack lặp lại; một dump dễ hiểu sai.
- **Dùng virtual thread thì sao?** `jcmd <pid> Thread.dump_to_file -format=json`, vì `Thread.print` không liệt kê chúng.
- **Bẫy:** "Restart ngay là xong." Restart xoá hết bằng chứng; lấy dump trước, ít nhất trên một instance.
