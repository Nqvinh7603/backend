---
title: "Service chậm hoặc quá tải mỗi sáng 9 giờ, bạn tối ưu theo thứ tự nào?"
level: mid
access: pro
order: 440
subtopic: scale-reliability
tags: [performance, problem-solving, caching]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [p99-latency-vs-average, blameless-postmortem-action-items, overload-protection-traffic-spike]
quiz:
  question: "Service chậm mỗi sáng 9 giờ, sếp bảo thêm Redis đi. Bước đầu tiên đúng là gì?"
  options:
    - "Thêm Redis ngay, vì cache luôn làm đọc nhanh hơn"
    - "Đo p99 theo endpoint, trace, slow query để tìm nút thắt"
    - "Tăng gấp đôi số instance trước giờ cao điểm"
    - "Viết lại service bằng một ngôn ngữ nhanh hơn"
  answer: 1
  why: "Đo trước, đoán sau: nếu thời gian nằm ở một query thiếu index hay chờ pool, Redis không giúp gì. Có baseline thì mới biết thay đổi nào thật sự có tác dụng."
---

## Trả lời ngắn

**Đo trước, đoán sau**: endpoint nào chậm, thời gian nằm ở đâu (DB, dependency, CPU, chờ pool). Rồi **sửa từ rẻ tới đắt**; "thêm Redis đi" chỉ là **một phương án**, phải đo nút thắt trước khi đồng ý.

```mermaid
flowchart TD
  M["Đo: metric, tracing,<br/>slow query log"] --> Q["Query, index, N+1"]
  Q --> C["Cache"]
  C --> A["Async, san tải"]
  A --> S["Scale: instance, replica"]
  S --> V["Đo lại so baseline"]
```

**3 ý phải nói:**

1. **Đo trước**: p50/p99 theo endpoint, trace, slow query log, mức dùng pool; theo **luật Amdahl**, sửa phần chiếm nhiều thời gian nhất.
2. **Rẻ trước, đắt sau**: query/index → cache → async → scale; có khi **đổi lịch hoặc tính sẵn** là đủ, không cần thêm máy.
3. Sếp nói "thêm Redis": **hỏi mục tiêu**, đo nút thắt, luôn có **baseline** và đo lại sau thay đổi.

## 1. Thứ tự tối ưu thế nào?

1. **Đo**: p50/p99 theo endpoint, trace phân rã thời gian, slow query log, mức dùng thread/connection pool, GC.
2. **Code và data access**: thiếu index, N+1, `SELECT *`, gọi tuần tự lẽ ra song song được, payload thừa.
3. **Cache**: dữ liệu đọc nhiều, đổi ít; chốt TTL, invalidation, hit rate mục tiêu.
4. **Async / san tải**: đẩy việc không cần đồng bộ (email, báo cáo) vào queue; job nặng dời khỏi giờ cao điểm.
5. **Scale**: thêm instance, read replica; đổi kiến trúc sau cùng.

Theo **luật Amdahl**: sửa phần chiếm nhiều thời gian nhất trước.

## 2. Ví dụ quá tải lúc 9 giờ sáng

Mọi nhân viên đăng nhập và mở dashboard cùng lúc. Có thể **không cần thêm capacity**:

- **Tính sẵn** dashboard lúc 8:50, cache theo phòng ban.
- **Giãn** job đồng bộ đang chạy đúng 9:00.
- **Đổi cảm nhận**: hiện khung trước, tải số liệu sau.

Mỗi bước **đo lại** để biết có hiệu quả.

## 3. Trả lời "thêm Redis đi" thế nào?

- Hỏi: **chậm ở đâu**, mục tiêu p99 bao nhiêu, dữ liệu có chịu được **stale** (cũ) không.
- Nếu nút thắt là một query thiếu index, Redis chỉ thêm **một hệ thống phải vận hành** và bài toán invalidation.

## Câu hỏi nối tiếp

- **Cache xong dữ liệu sai thì sao?** TTL, cache-aside, xoá key khi ghi.
- **Không có số thì sao?** Không biết mình đã sửa được gì; luôn ghi baseline trước khi đổi.
- **Bẫy:** "Chậm thì thêm server." Nút thắt là DB hoặc lock thì thêm app server còn làm tệ hơn.

::::deep[Luật Amdahl trong tối ưu hiệu năng]
Nếu một phần chiếm tỉ lệ p của tổng thời gian và bạn làm nó nhanh gấp s lần, tổng chỉ nhanh lên 1 / ((1 − p) + p/s). Ví dụ query chiếm 80% thời gian request: làm nó nhanh gấp 10 lần thì request nhanh ~3,6 lần. Còn tối ưu phần serialize chiếm 5% thì dù nhanh vô hạn cũng chỉ được ~5%. Vì vậy trace phân rã thời gian phải có trước mọi quyết định.
::::
