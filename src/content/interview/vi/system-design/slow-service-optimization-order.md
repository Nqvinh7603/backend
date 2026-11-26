---
title: "Service chậm hoặc quá tải mỗi sáng 9 giờ, bạn tối ưu theo thứ tự nào?"
level: mid
access: pro
order: 100
tags: [performance, problem-solving, caching]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [p99-latency-vs-average, problem-definition-5-whys-root-cause, overload-protection-traffic-spike]
---

## Trả lời ngắn

Đo trước, đoán sau: xác định endpoint nào chậm, thời gian nằm ở đâu (DB, dependency, CPU, chờ pool) bằng metric và tracing. Rồi sửa từ rẻ đến đắt: query/index và N+1 → cache → xử lý bất đồng bộ hoặc san tải → scale. Khi sếp nói "thêm Redis đi", coi đó là một phương án, hỏi mục tiêu và đo nút thắt trước khi đồng ý.

## Giải thích sâu

Thứ tự gợi ý:

1. **Đo**: p50/p99 theo endpoint, trace phân rã thời gian, slow query log, thread/connection pool usage, GC.
2. **Sửa code và data access**: thiếu index, N+1, `SELECT *`, gọi tuần tự có thể song song, payload thừa.
3. **Cache**: dữ liệu đọc nhiều, đổi ít; xác định TTL, invalidation và hit rate mục tiêu.
4. **Async / san demand**: đẩy việc không cần đồng bộ (email, báo cáo) vào queue; job nặng dời khỏi giờ cao điểm.
5. **Scale**: thêm instance, read replica; cuối cùng mới đổi kiến trúc.

Ví dụ quá tải lúc 9 giờ sáng: mọi nhân viên đăng nhập và mở dashboard cùng lúc. Có thể không cần tăng capacity: tính sẵn dashboard lúc 8:50, cache theo phòng ban, giãn job đồng bộ chạy lúc 9:00, hoặc đổi perception (hiện khung trước, tải số liệu sau). Mỗi bước đo lại để biết có hiệu quả.

Với "thêm Redis": hỏi chậm ở đâu, mục tiêu p99 bao nhiêu, dữ liệu có chịu được stale không. Nếu nút thắt là một query thiếu index, Redis chỉ thêm một hệ thống phải vận hành và bài toán invalidation.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: tối ưu theo Amdahl, sửa phần chiếm nhiều thời gian nhất trước.
- Nối tiếp: "Sau khi cache, dữ liệu sai thì sao?" — nói về TTL, cache-aside, xoá key khi ghi.
- Luôn có baseline và đo sau thay đổi; không có số thì không biết mình đã sửa được gì.
- **Hiểu lầm thường gặp:** chậm thì thêm server. Nếu nút thắt là database hoặc lock, thêm app server còn làm tệ hơn.
