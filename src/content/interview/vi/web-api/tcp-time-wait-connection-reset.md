---
title: "TIME_WAIT là gì, và log báo \"Connection reset by peer\" thì bạn nghi những nguyên nhân nào?"
level: mid
access: pro
order: 410
subtopic: failure-handling
tags: [tcp, networking, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, stale-tcp-connections-after-db-failover, l4-vs-l7-load-balancer]
---

## Trả lời ngắn

**TIME_WAIT** là trạng thái bên **chủ động đóng** connection TCP phải giữ khoảng **2×MSL** (Linux cố định 60 giây) để gói trễ không lẫn vào connection mới cùng 4-tuple (IP và port hai đầu). Nó thành vấn đề khi client **mở rồi đóng liên tục** tới cùng đích: hết ephemeral port, lỗi `Cannot assign requested address`. **"Connection reset by peer"** nghĩa là bên kia gửi **RST**: thường do gửi request lên connection keep-alive mà server/LB đã đóng vì idle, server crash/restart, hoặc proxy cắt connection.

## 1. TIME_WAIT gây cạn port thế nào?

- Mỗi connection ra ngoài chiếm **một cổng nguồn**; dải ephemeral mặc định khoảng **28k cổng** (`32768–60999`).
- Mở 500 connection/giây tới cùng một đích, mỗi cái giữ 60s → **30k** → cạn cổng.
- Kiểm tra: `ss -tan state time-wait | wc -l`.

## 2. Chữa TIME_WAIT thế nào?

- **Đúng**: **tái sử dụng connection** (connection pool, HTTP keep-alive), không phải chỉnh kernel.
- **Phụ trợ**: `net.ipv4.tcp_tw_reuse=1` cho phía client, mở rộng `ip_local_port_range`.
- **Đừng** dùng `tcp_tw_recycle`: đã bị gỡ khỏi Linux vì phá client sau NAT.

## 3. "Connection reset by peer" do đâu?

| Nguyên nhân | Dấu hiệu | Cách chữa |
|---|---|---|
| Keep-alive bị server đóng do idle | Lỗi rải rác ở request đầu sau thời gian rảnh | Idle timeout của client pool ngắn hơn server/LB |
| Server restart, OOM, deploy | Lỗi dồn theo thời điểm deploy | Graceful shutdown, retry request idempotent |
| LB/firewall cắt connection | Đúng sau N phút idle | Keepalive, `maxLifetime` ngắn hơn timeout |
| Accept queue đầy | Đi kèm tải cao | Tăng capacity, `somaxconn`, giảm tải |
| Server đóng sớm khi body quá lớn | Upload lớn | Giới hạn kích thước rõ, trả `413` |

**Debug**: so timestamp với deploy/GC, `tcpdump` xem ai gửi RST, đối chiếu idle timeout dọc đường (app server, LB, NAT).

## Tóm tắt

- TIME_WAIT: bên chủ động đóng giữ 60s, là cơ chế đúng của TCP.
- Cạn port do mở/đóng connection liên tục; sửa bằng tái sử dụng connection.
- Reset by peer: bên kia gửi RST, hay gặp nhất là keep-alive idle bị đóng.
- Idle timeout: client < server < LB.

## Câu hỏi nối tiếp

- **Khác `Connection refused` ra sao?** Refused là không ai nghe cổng, RST ngay khi SYN; timeout là gói bị drop im lặng.
- **Quy tắc vàng về idle timeout?** Client < server < LB, để phía client luôn đóng trước một cách có kiểm soát.
- **Server có nhiều TIME_WAIT thì sao?** Thường vô hại; vấn đề nằm ở phía client mở connection ngắn hạn.
- **Bẫy:** "TIME_WAIT nhiều là bug cần tắt." Nó là cơ chế đúng của TCP; thứ cần sửa là việc không tái sử dụng connection.
