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
  why: "Phải đo trước, vì nếu thời gian nằm ở một query thiếu index hay chờ pool, Redis không giúp gì. Có baseline thì mới biết thay đổi nào thật sự có tác dụng."
  wrong:
    - "Chưa đo thì chưa biết chậm ở đọc, ghi, lock hay pool. Cache còn kéo theo dữ liệu cũ và việc invalidate."
    - "Nếu nút thắt là DB hay một dependency thì thêm instance chỉ dồn thêm kết nối vào chỗ nghẽn."
    - "Viết lại là phương án đắt nhất, mà service backend thường chậm ở I/O như DB chứ ít khi do ngôn ngữ."
---

## Trả lời ngắn

Đo trước để biết endpoint nào chậm và thời gian nằm ở đâu: DB, service khác, CPU hay chờ pool. Sau đó sửa từ việc rẻ tới việc đắt.

```mermaid
flowchart TD
  M["Đo: metric, tracing,<br/>slow query log"] --> Q["Query, index, N+1"]
  Q --> C["Cache"]
  C --> A["Async, san tải"]
  A --> S["Scale: instance, replica"]
  S --> V["Đo lại so baseline"]
```

**3 ý phải nói:**

1. Đo p99, trace, slow query trước.
2. Rẻ trước: query, rồi cache, rồi scale.
3. Luôn có baseline, đo lại sau khi sửa.

## 1. Đọc trace để tìm nút thắt

Lấy trace (dòng thời gian của một request qua các service) lúc 9:05. Giả sử request mất 2 giây, trong đó 1,6 giây là một câu SQL. Mọi phần còn lại có nhanh tới đâu cũng chỉ bớt được 0,4 giây, nên phải sửa câu SQL trước.

Trước khi sửa, ghi lại p99 theo endpoint và slow query log. Đó là baseline để so sau này.

## 2. Sửa query trước, thêm instance sau

1. Query và code: thêm index, bỏ N+1, gọi song song những lời gọi độc lập.
2. Cache dữ liệu đọc nhiều, ít đổi.
3. Đẩy việc không cần làm ngay vào queue.
4. Thêm instance hoặc read replica.

Đo lại sau mỗi bước, đạt mục tiêu p99 thì dừng.

## 3. Tính sẵn dashboard và dời job khỏi 9 giờ

Quá tải đúng một khung giờ thường do nhiều việc dồn vào nhau. Mọi người cùng đăng nhập, cùng mở dashboard, đúng lúc một job đồng bộ chạy lúc 9:00. Tính sẵn dashboard từ 8:50 và dời job sang giờ vắng thì có khi không cần thêm máy.

## Câu hỏi nối tiếp

- **Sếp bảo thêm Redis thì trả lời sao?** Hỏi chậm ở đâu và p99 cần bao nhiêu. Nếu do query thiếu index, Redis chỉ thêm một hệ thống phải vận hành.
- **Sửa phần nào trước?** Phần chiếm nhiều thời gian nhất, theo luật Amdahl.
- **Bẫy:** Thêm app server khi DB đang nghẽn làm mọi thứ chậm hơn, vì mỗi instance mới mở thêm connection vào đúng DB đó.
