---
title: "Lỗi \"Connection is not available, request timed out after 30000ms\" nghĩa là gì, bạn xử lý thế nào?"
level: mid
access: pro_only
order: 620
subtopic: connection-pool
tags: [connection-pool, hikaricp, troubleshooting]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-pool-sizing]
quiz:
  question: "HikariCP báo `Connection is not available, request timed out after 30000ms`. Nguyên nhân thường gặp nhất là gì?"
  options:
    - "Connection bị giữ quá lâu: transaction dài, gọi HTTP trong `@Transactional`, leak"
    - "Pool quá nhỏ, cứ tăng `maximumPoolSize` lên vài trăm là hết"
    - "Database từ chối đăng nhập vì sai mật khẩu và thử lại suốt 30 giây"
    - "`connectionTimeout` quá ngắn, nên tăng lên vài phút cho an toàn"
  answer: 0
  why: "Theo Little's Law, thời gian giữ connection quyết định throughput, nên pool cạn hầu như luôn do giữ lâu. Tăng pool chỉ đẩy tải sang DB và che bug; tăng `connectionTimeout` chỉ làm thread treo lâu hơn."
  wrong:
    - "Pool nhỏ hiếm khi là gốc. Vài trăm connection chỉ đẩy tải sang DB và che đi đoạn code giữ connection lâu."
    - "Sai mật khẩu thì lỗi xác thực hiện rõ ngay khi pool khởi động, không phải nguyên nhân thường gặp của lỗi này."
    - "Chờ lâu hơn không tạo thêm connection rảnh. Thread chỉ treo lâu hơn rồi vẫn timeout."
---

## Trả lời ngắn

Pool hết connection rảnh và thread đã chờ quá `connectionTimeout`, mặc định 30 giây. Nguyên nhân thường là connection bị giữ quá lâu: transaction dài, gọi HTTP trong `@Transactional`, hoặc code quên trả.

```mermaid
flowchart TD
  H["Connection bị giữ lâu<br/>transaction dài, leak"] --> P["Pool cạn<br/>active = max, idle = 0"]
  R["Request mới"] --> P
  P --> W["Chờ connectionTimeout<br/>mặc định 30 giây"]
  W --> X["Lỗi timeout,<br/>waiting tăng"]
```

**3 ý phải nói:**

1. Thời gian giữ quyết định throughput.
2. Không gọi mạng trong `@Transactional`.
3. Timeout ngắn để báo lỗi nhanh.

## 1. Dòng log HikariCP cho biết pool đang cạn

Các bản HikariCP gần đây in thêm trạng thái pool ngay sau thông báo lỗi, dạng `total=10, active=10, idle=0, waiting=25`. Cả 10 connection đang bị giữ và 25 thread đang chờ.

Tiếp theo, xem chúng bị giữ bao lâu ở metric `hikaricp.connections.usage`, và số thread chờ ở `hikaricp.connections.pending`.

## 2. Gọi cổng thanh toán trong `@Transactional` giữ connection 800 ms

```java
@Transactional
public void checkout(Order o) {
  repo.save(o);
  paymentClient.charge(o);   // 800 ms giữ connection mà không dùng
}
```

Mười connection, mỗi cái bận ít nhất 0,8 giây, thì pool phục vụ tối đa 10 / 0,8 = 12,5 request mỗi giây (định luật Little). Khách vào nhanh hơn mức đó là hàng chờ dài dần, dù DB gần như không có việc.

Cách sửa là tách làm ba bước: lưu đơn ở trạng thái chờ rồi commit, gọi cổng thanh toán, sau đó mở transaction ngắn thứ hai để ghi kết quả.

`spring.jpa.open-in-view` mặc định bật, nên connection có thể bị giữ từ câu SQL đầu tiên tới hết request. Đặt `false` cho API.

## 3. Ba thông số chặn việc giữ connection quá lâu

| Thông số | Tác dụng |
|---|---|
| `connectionTimeout` 1–3 giây | báo lỗi nhanh thay vì treo thread |
| `statement_timeout` phía PostgreSQL | huỷ truy vấn chạy quá lâu |
| `leakDetectionThreshold` | log chỗ code giữ connection quá ngưỡng |

## Câu hỏi nối tiếp

- **Có nên tăng pool lên 100?** Chỉ khi có thread chờ, thời gian giữ đã ngắn và DB còn dư sức. Nếu không, tải chỉ dồn xuống DB.
- **Vì sao 30 giây là quá dài?** Người dùng đã bỏ đi, còn thread vẫn bị chiếm và server cạn thread theo.
- **Bẫy:** Khởi động lại DB khi thấy lỗi này là tìm sai chỗ. DB thường vẫn khoẻ, còn app sẽ lại cạn pool.
