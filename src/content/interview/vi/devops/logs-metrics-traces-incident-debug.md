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
  why: "Metric cho biết có vấn đề không, lớn cỡ nào, từ khi nào; trace chỉ ra span nào mất 5 giây; log theo traceId cho chi tiết. Grep log trước thì chìm trong dữ liệu mà không biết tìm gì."
  wrong:
    - "Grep log cả hệ thống khi chưa biết tìm gì, ở service nào, lúc nào thì chỉ chìm trong dữ liệu."
    - "Lỗi chỉ thỉnh thoảng xảy ra nên trace ngẫu nhiên gần như chắc là request bình thường. Metric mới chỉ ra lúc nào chậm."
    - "Log cho chi tiết từng sự kiện, nhưng không cho thấy chậm thường xuyên cỡ nào hay span nào ngốn 5 giây."
---

## Trả lời ngắn

**Metric** trả lời "**có vấn đề không, lớn cỡ nào**" và dùng để cảnh báo; **trace** trả lời "**chậm ở đâu**"; **log** trả lời "**chuyện gì xảy ra**". Điều tra theo thứ tự đó, nối bằng **traceId**.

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

## 1. Điều tra theo các bước nào?

Giống khám bệnh: đo nhiệt độ (metric) để biết có sốt; chụp phim (trace) để biết chỗ nào; xét nghiệm chi tiết (log) để biết bệnh gì.

1. **Metric**: p99 tăng lúc nào; trùng lúc deploy, GC, pool chờ kết nối không? **Một pod hay tất cả?**
2. **Trace**: lọc trace trên 3 giây; span chậm là DB, cổng thanh toán, hay **khoảng trống không có span** (chờ thread, GC)?
3. **Log**: lọc theo traceId xem thử lại, timeout, câu SQL.

## 2. Con số 5 giây gợi ý gì?

Thường là **một timeout**, không phải xử lý chậm thật: DNS thử lại (resolver Linux chờ 5 giây), timeout kết nối, hoặc thử lại sau timeout.

## 3. Ba loại tín hiệu khác nhau thế nào?

| | Metric | Trace | Log |
|---|---|---|---|
| Câu hỏi | bao nhiêu, xu hướng | ở đâu trong chuỗi gọi | chi tiết gì |
| Chi phí | thấp | vừa (lấy mẫu) | cao |
| Dùng cảnh báo | chính | hiếm | hạn chế |

## Câu hỏi nối tiếp

- **Cảnh báo theo gì?** Theo SLO (tỉ lệ request dưới 300 ms), không theo ngưỡng CPU.
- **Vì sao nhìn p99 mà không nhìn trung bình?** Trung bình che mất số ít request rất chậm.
- **Request chậm không có trace?** Head sampling đã bỏ nó: dùng tail sampling hoặc exemplar.
- **Bẫy:** "Có log tập trung là đủ." Thiếu metric và trace thì không biết bắt đầu tìm từ đâu.
