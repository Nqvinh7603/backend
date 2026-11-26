---
title: "Định lý CAP nói gì, chữ C trong CAP khác ACID ra sao, và quorum R + W > N giúp gì?"
level: mid
access: free
order: 110
tags: [cap, consistency, distributed-systems]
posts: [nguyen-tac-scalability-performance-availability]
related: [prioritize-nfr-wallet-vs-social-network, availability-99-5-to-99-95]
---

## Trả lời ngắn

CAP: khi có network partition (P), hệ thống phân tán phải chọn giữa Consistency (mọi đọc thấy bản ghi mới nhất hoặc lỗi) và Availability (mọi node còn sống đều trả lời). Partition không tránh được nên lựa chọn thật là CP hay AP lúc có sự cố; khi không có partition thì vẫn có thể có cả hai. C trong CAP là linearizability giữa các bản sao, còn C trong ACID là dữ liệu thoả ràng buộc nghiệp vụ.

## Giải thích sâu

| | CP | AP |
|---|---|---|
| Khi partition | Từ chối ghi/đọc ở phía thiểu số | Vẫn trả lời, có thể dữ liệu cũ |
| Ví dụ | ZooKeeper, etcd, số dư ví | Cassandra (mặc định), DNS, feed, giỏ hàng |
| Đổi lại | Mất availability tạm thời | Phải hoà giải xung đột sau |

PACELC bổ sung phần thực tế hơn: khi không partition (Else), vẫn phải đổi Latency lấy Consistency. Synchronous replication sang region khác cho consistency nhưng mỗi lần ghi tốn thêm hàng chục ms.

Quorum trong hệ thống kiểu Dynamo/Cassandra: N bản sao, ghi chờ W node xác nhận, đọc hỏi R node. Nếu R + W > N, tập đọc và tập ghi luôn giao nhau ít nhất một node, nên đọc thấy bản ghi mới nhất (với điều kiện đồng hồ/phiên bản giải quyết đúng). N = 3, W = 2, R = 2 là cấu hình phổ biến (`QUORUM`): chịu mất một node mà vẫn đọc ghi được. W = 1, R = 1 nhanh nhất nhưng chỉ eventual consistency.

ACID consistency là trách nhiệm của database và ứng dụng: constraint, foreign key, `CHECK (balance >= 0)`. Một hệ thống có thể linearizable mà vẫn vi phạm nghiệp vụ, và ngược lại.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đừng nói "chọn 2 trong 3"; nói "khi partition xảy ra, chọn C hay A cho từng luồng".
- Ý ghi điểm Senior: một hệ thống chọn khác nhau theo dữ liệu: số dư CP, lịch sử giao dịch hay thông báo AP.
- Nối tiếp: "Quorum có đảm bảo linearizable tuyệt đối không?" — chưa, còn sloppy quorum, hinted handoff và last-write-wins với lệch đồng hồ.
- **Hiểu lầm thường gặp:** hệ thống CA tồn tại trong môi trường phân tán. Một node đơn mới là CA; đã qua mạng thì phải chịu P.
