---
title: "TIME_WAIT là gì, và log báo \"Connection reset by peer\" thì bạn nghi những nguyên nhân nào?"
level: mid
access: pro
order: 410
subtopic: failure-handling
tags: [tcp, networking, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, stale-tcp-connections-after-db-failover, l4-vs-l7-load-balancer]
quiz:
  question: "Service mở rồi đóng một connection HTTP mới cho mỗi request tới cùng một đích, rồi gặp lỗi `Cannot assign requested address`. Cách sửa đúng?"
  options:
    - "Bật `tcp_tw_recycle` để dọn TIME_WAIT nhanh hơn"
    - "Giảm thời gian TIME_WAIT trong kernel xuống 1 giây"
    - "Tăng `maxThreads` của Tomcat ở service đích"
    - "Tái sử dụng connection bằng pool hoặc keep-alive"
  answer: 3
  why: "Mỗi connection đóng chủ động để lại một TIME_WAIT giữ ephemeral port 60 giây, nên mở-đóng liên tục làm cạn port. Tái sử dụng connection chữa tận gốc; `tcp_tw_recycle` đã bị gỡ khỏi Linux."
---

## Trả lời ngắn

**TIME_WAIT** là trạng thái bên **chủ động đóng** giữ khoảng **2×MSL** (Linux cố định 60 giây) để gói trễ không lẫn vào connection mới; mở rồi đóng liên tục tới cùng đích thì **cạn ephemeral port**. **"Connection reset by peer"** là bên kia gửi **RST**, hay gặp nhất khi gửi lên connection keep-alive đã bị đóng vì idle.

```mermaid
flowchart TD
  A["bên chủ động đóng"] --> T["TIME_WAIT 60s"]
  T -->|"mở, đóng liên tục"| P["cạn ephemeral port"]
  P --> F["sửa: pool, keep-alive"]
  K["keep-alive idle<br/>bị server hoặc LB đóng"] -->|"client gửi tiếp"| R["RST: reset by peer"]
  R --> I["sửa: idle client ngắn nhất"]
```

**3 ý phải nói:**

1. TIME_WAIT là **cơ chế đúng** của TCP; cạn port (`Cannot assign requested address`) chữa bằng **tái sử dụng connection**, không phải chỉnh kernel.
2. Reset by peer do **keep-alive idle bị đóng**, server restart/crash, hoặc proxy/firewall cắt connection.
3. Idle timeout xếp **client < server < LB**; đừng dùng `tcp_tw_recycle` (đã bị gỡ khỏi Linux).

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

## Câu hỏi nối tiếp

- **Khác `Connection refused` ra sao?** Refused là không ai nghe cổng, RST ngay khi SYN; timeout là gói bị drop im lặng.
- **Quy tắc vàng về idle timeout?** Client < server < LB, để phía client luôn đóng trước một cách có kiểm soát.
- **Server có nhiều TIME_WAIT thì sao?** Thường vô hại; vấn đề nằm ở phía client mở connection ngắn hạn.
- **Bẫy:** "TIME_WAIT nhiều là bug cần tắt." Nó là cơ chế đúng của TCP; thứ cần sửa là việc không tái sử dụng connection.
