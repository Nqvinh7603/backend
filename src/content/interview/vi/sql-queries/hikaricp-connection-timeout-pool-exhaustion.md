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

Pool **hết connection rảnh** và thread chờ quá `connectionTimeout` (mặc định 30 giây). Gần như luôn do connection **bị giữ quá lâu**, không phải pool nhỏ: transaction dài, gọi HTTP trong `@Transactional`, quên trả.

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

## 1. Vì sao giữ lâu lại nghẽn?

Giống bãi xe 10 chỗ: mỗi xe đỗ 1 giờ thì mỗi giờ chỉ phục vụ được 10 xe, xây thêm cổng cũng vậy.

- 10 connection, mỗi cái giữ 1 giây: chỉ được **10 request/giây** (định luật Little).
- Xem metric `hikaricp.connections.usage` (giữ bao lâu) và `pending` (bao nhiêu thread chờ).

## 2. Nguyên nhân hay gặp nhất?

```java
@Transactional
public void checkout(Order o) {
  repo.save(o);
  paymentClient.charge(o);   // 800 ms giữ connection mà không dùng
}
```

Sửa: gọi bên ngoài trước hoặc sau, chỉ mở transaction ngắn để ghi. Đặt `spring.jpa.open-in-view=false` vì nó giữ connection suốt request.

## 3. Còn cách phòng nào?

| Cách | Tác dụng |
|---|---|
| `connectionTimeout` 1–3 giây | báo lỗi nhanh thay vì treo thread |
| `statement_timeout` phía DB | một truy vấn tệ không chiếm mãi |
| `leakDetectionThreshold` | log chỗ code quên trả |

## Câu hỏi nối tiếp

- **Có nên tăng pool lên 100?** Chỉ khi có người chờ và DB còn dư sức; nếu không chỉ dồn nghẽn xuống DB.
- **Vì sao 30 giây là quá dài?** API nên báo lỗi trong 1–3 giây; chờ 30 giây làm cạn thread cả server.
- **Bẫy:** "Timeout pool nghĩa là DB chết." Thường DB vẫn sống; app mới là bên giữ connection.
