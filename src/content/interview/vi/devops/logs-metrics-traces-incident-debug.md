---
title: "Log, metric và trace khác vai trò thế nào? API thỉnh thoảng chậm 5 giây thì bạn dùng cái nào trước?"
level: senior
access: max
order: 780
subtopic: observability
tags: [observability, tracing, metrics, logging]
posts: [logging-tap-trung-elk-va-structured-log]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, blue-green-vs-canary-deployment]
quiz:
  question: "API thỉnh thoảng chậm đúng 5 giây. Bạn điều tra theo thứ tự nào?"
  options:
    - "Log → metric → trace: grep log toàn hệ thống trước"
    - "Trace → log → metric: mở ngẫu nhiên một trace trước"
    - "Chỉ cần log, vì log đã có mọi chi tiết cần thiết"
    - "Metric → trace → log, nối với nhau bằng traceId"
  answer: 3
  why: "Metric cho biết có vấn đề không, lớn cỡ nào, từ khi nào; trace chỉ ra span nào mất 5 giây; log theo traceId cho chi tiết. Grep log trước thì ra quá nhiều dòng mà chưa biết cần tìm gì."
  wrong:
    - "Grep log cả hệ thống khi chưa biết tìm gì, ở service nào, lúc nào thì kết quả quá nhiều, không lọc nổi."
    - "Lỗi chỉ thỉnh thoảng xảy ra nên trace ngẫu nhiên gần như chắc là request bình thường. Metric mới chỉ ra lúc nào chậm."
    - "Log cho chi tiết từng sự kiện, nhưng không cho thấy chậm thường xuyên cỡ nào hay span nào mất 5 giây."
---

## Trả lời ngắn

Xem metric trước để biết chậm từ lúc nào, mở trace để thấy chậm ở đâu, rồi đọc log theo traceId để biết vì sao.

```mermaid
flowchart TD
  M["Metric: p99 tăng từ 10:05"] --> T["Trace request chậm:<br/>span nào mất 5 s?"]
  T -->|"traceId"| L["Log của đúng request đó"]
  L --> C["Nguyên nhân: timeout, pool"]
```

**3 ý phải nói:**

1. Metric để cảnh báo.
2. Trace khoanh vùng, log chi tiết.
3. 5 giây tròn thường là timeout.

## 1. Metric cho biết chậm từ lúc nào

Biểu đồ cho thấy p99 tăng từ 10:05, hãy xem lúc đó có gì: một lần deploy, GC dừng lâu, hay pool hết kết nối. Tách theo pod nữa. Chỉ một pod chậm thì nghi pod đó hoặc node của nó, tất cả cùng chậm thì nghi thứ dùng chung như DB.

Metric chỉ là con số gộp nên rẻ, đếm được mọi request và hợp để đặt cảnh báo.

## 2. Tìm bước chậm bằng trace và log

Lọc trace trên 3 giây trong khoảng đó, rồi tìm span dài nhất, như câu SQL hay lời gọi cổng thanh toán. Có khi trace có một khoảng trống không span nào phủ, lúc ấy request đang chờ thread hoặc JVM đang GC.

Lấy traceId của trace này đi lọc log, thấy đúng các dòng của request đó: lần thử lại, lỗi timeout, câu SQL đã chạy. Log chi tiết nhất nhưng lưu cũng tốn nhất, nên để cuối, khi đã biết tìm gì.

## 3. Chậm đúng 5 giây thường do timeout

Xử lý chậm thật thì thời gian lúc 3 giây, lúc 7 giây. Lần nào cũng 5 giây thì gần như chắc có một timeout đứng sau. Nghi DNS trước: resolver Linux mặc định chờ 5 giây rồi mới hỏi lại. Sau đó mới tới timeout của HTTP client và pool.

## Câu hỏi nối tiếp

- **Đặt cảnh báo theo gì?** Theo SLO, ví dụ tỉ lệ request dưới 300 ms.
- **Request chậm không có trace?** Head sampling đã bỏ nó. Dùng tail sampling để giữ trace chậm.
- **Bẫy:** Chỉ có log tập trung thì bạn sẽ grep cả hệ thống mà không biết tìm ở service nào, lúc mấy giờ.
