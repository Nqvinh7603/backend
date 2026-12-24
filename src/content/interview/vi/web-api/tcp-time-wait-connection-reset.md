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
  wrong:
    - "`tcp_tw_recycle` đã bị gỡ khỏi Linux, và khi còn thì làm rớt kết nối của client đứng sau NAT."
    - "Trên Linux, TIME_WAIT cố định 60 giây trong kernel, không có tham số nào để hạ xuống."
    - "Lỗi nằm ở phía gọi: nó hết ephemeral port. Số thread của service đích không liên quan."
---

## Trả lời ngắn

**TIME_WAIT** là bên **chủ động đóng** giữ kết nối **60 giây** để gói trễ không lẫn vào kết nối mới. **Connection reset** là bên kia gửi **RST** cắt ngang.

```mermaid
flowchart TD
  A["bên chủ động đóng"] --> T["TIME_WAIT 60s"]
  T -->|"mở, đóng liên tục"| P["cạn ephemeral port"]
  P --> F["sửa: pool, keep-alive"]
  K["keep-alive idle<br/>bị server hoặc LB đóng"] -->|"client gửi tiếp"| R["RST: reset by peer"]
  R --> I["sửa: idle client ngắn nhất"]
```




**3 ý phải nói:**

1. Cạn port thì dùng lại kết nối.
2. Reset hay do kết nối rảnh bị đóng.
3. Idle timeout: client < LB < server.

## 1. TIME_WAIT gây cạn port thế nào?

Giống bãi xe phải để trống chỗ 1 phút sau khi xe rời đi: xe ra vào liên tục thì hết chỗ dù bãi không đông.

- Mỗi kết nối ra ngoài chiếm **một cổng nguồn**; mặc định có khoảng **28 nghìn cổng**.
- Mở 500 kết nối/giây tới cùng đích, mỗi cái giữ 60 giây → **30 nghìn** → hết cổng, lỗi `Cannot assign requested address`.

**Sửa đúng**: **dùng lại kết nối** (connection pool, keep-alive), không chỉnh kernel.

## 2. "Connection reset by peer" do đâu?

| Nguyên nhân | Dấu hiệu |
|---|---|
| Kết nối keep-alive bị đóng vì rảnh | Lỗi ở request đầu sau lúc rảnh |
| Server restart, OOM, deploy | Lỗi dồn đúng lúc deploy |
| Load balancer, firewall cắt | Đúng sau N phút rảnh |

## 3. Điều tra thế nào?

So thời điểm lỗi với lịch deploy; `tcpdump` xem ai gửi RST; đối chiếu idle timeout dọc đường (app, LB, NAT).

## Câu hỏi nối tiếp

- **Khác `Connection refused` ra sao?** Refused là không ai nghe ở cổng đó, bị từ chối ngay.
- **Dùng `tcp_tw_recycle` được không?** Không; đã bị gỡ khỏi Linux vì làm hỏng client sau NAT.
- **Bẫy:** "TIME_WAIT nhiều là bug cần tắt." Nó là cơ chế đúng; cần sửa việc không dùng lại kết nối.
