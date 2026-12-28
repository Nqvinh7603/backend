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
  why: "Mỗi connection đóng chủ động để lại một TIME_WAIT giữ ephemeral port 60 giây, nên mở-đóng liên tục làm cạn port. Tái sử dụng connection mới xử lý đúng nguyên nhân; `tcp_tw_recycle` đã bị gỡ khỏi Linux."
  wrong:
    - "`tcp_tw_recycle` đã bị gỡ khỏi Linux, và khi còn thì làm rớt kết nối của client đứng sau NAT."
    - "Trên Linux, TIME_WAIT cố định 60 giây trong kernel, không có tham số nào để hạ xuống."
    - "Lỗi nằm ở phía gọi: nó hết ephemeral port. Số thread của service đích không liên quan."
---

## Trả lời ngắn

TIME_WAIT là lúc bên chủ động đóng giữ kết nối 60 giây để gói trễ không lẫn vào kết nối mới. "Connection reset by peer" là bên kia gửi RST cắt ngang.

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
2. Reset hay do kết nối rảnh đã bị đóng.
3. Idle timeout: client < LB < server.

## 1. Mở 500 kết nối mỗi giây làm cạn ephemeral port

Service gọi API thanh toán 500 lần mỗi giây, lần nào cũng mở kết nối mới rồi đóng. Kết nối đã đóng còn giữ cổng nguồn 60 giây, tức cần 500 × 60 = 30.000 cổng.

Linux mặc định chỉ có khoảng 28.000 cổng cho mỗi đích, nên kết nối mới lỗi `Cannot assign requested address`. Cách sửa là dùng connection pool hoặc keep-alive để nhiều request đi chung một kết nối.

## 2. Thời điểm lỗi gợi ý nguyên nhân của `Connection reset by peer`

| Nguyên nhân | Dấu hiệu |
|---|---|
| Kết nối keep-alive bị đóng vì rảnh | Lỗi ở request đầu sau lúc rảnh |
| Server restart, OOM, deploy | Lỗi dồn đúng lúc deploy |
| Load balancer, firewall cắt | Lỗi sau đúng N phút rảnh |

Dòng đầu xảy ra khi server đóng kết nối rảnh đúng lúc client gửi tiếp. Idle timeout của client ngắn nhất thì client luôn bỏ kết nối trước.

## 3. Dùng `tcpdump` để biết bên nào gửi RST

Trước hết so giờ lỗi với lịch deploy. Nếu không khớp, chạy `tcpdump` ở cả client và server: client nhận RST mà server không gửi thì thiết bị ở giữa đã cắt. Sau đó so idle timeout của app, LB, NAT.

## Câu hỏi nối tiếp

- **`Connection refused` khác gì?** Không chương trình nào nghe ở cổng đó, nên bị từ chối ngay.
- **Có bật `tcp_tw_recycle` được không?** Không, nó đã bị gỡ khỏi Linux vì làm rớt kết nối của client sau NAT.
- **Bẫy:** Thấy nhiều TIME_WAIT rồi tìm cách tắt nó là sửa sai chỗ. TCP chạy đúng, lỗi ở code mở kết nối mới cho từng request.
