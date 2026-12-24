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
  wrong:
    - "Chưa đo thì chưa biết chậm ở đọc, ghi, lock hay pool. Cache còn kéo theo dữ liệu cũ và việc invalidate."
    - "Nếu nút thắt là DB hay một dependency thì thêm instance chỉ dồn thêm kết nối vào chỗ nghẽn."
    - "Viết lại là phương án đắt nhất, mà service backend thường chậm ở I/O như DB chứ ít khi do ngôn ngữ."
---

## Trả lời ngắn

**Đo trước, đoán sau**: endpoint nào chậm, thời gian nằm ở đâu (DB, dependency, CPU, chờ pool). Rồi **sửa từ rẻ tới đắt**; "thêm Redis đi" chỉ là **một phương án**.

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

## 1. Thứ tự tối ưu thế nào?

Giống sửa xe chạy yếu: kiểm lốp non và lọc gió trước, chưa vội thay động cơ.

1. **Đo**: p99 theo endpoint, **trace** (dòng thời gian của một request qua các service), slow query log.
2. **Code**: thiếu index, N+1, gọi tuần tự lẽ ra song song.
3. **Cache** dữ liệu đọc nhiều, đổi ít.
4. **Async**: việc không cần đồng bộ đẩy vào queue.
5. **Scale**: thêm instance, replica.

## 2. Ví dụ quá tải lúc 9 giờ sáng

Mọi người đăng nhập cùng lúc. Có khi **không cần thêm máy**:

- **Tính sẵn** dashboard lúc 8:50.
- **Dời** job đồng bộ đang chạy đúng 9:00.

## 3. Trả lời "thêm Redis đi" thế nào?

Hỏi **chậm ở đâu**, mục tiêu p99 bao nhiêu. Nếu nút thắt là một query thiếu index, Redis chỉ thêm **một hệ thống phải vận hành**.

## Câu hỏi nối tiếp

- **Sửa phần nào trước?** Phần chiếm nhiều thời gian nhất (luật Amdahl).
- **Không có số thì sao?** Không biết mình đã sửa được gì.
- **Bẫy:** "Chậm thì thêm server." Nút thắt là DB thì thêm app server còn tệ hơn.
