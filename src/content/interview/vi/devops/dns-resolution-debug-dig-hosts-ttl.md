---
status: hidden
title: "Đã đổi bản ghi DNS mà server vẫn gọi tới IP cũ: kiểm tra bằng dig, /etc/hosts và TTL thế nào?"
level: mid
access: pro
order: 1610
subtopic: net-debug
tags: [dns, linux, networking, troubleshooting]
posts: [go-loi-mang-dig-curl-ss-openssl]
related: [route53-records-ttl-server-migration, linux-server-troubleshooting-disk-cpu-port]
quiz:
  question: "`dig +short api.example.com @8.8.8.8` trả IP mới, nhưng `curl` trên cùng server vẫn tới IP cũ. Nghi ngờ đầu tiên?"
  options:
    - "Route 53 chưa lan truyền xong bản ghi mới"
    - "`curl` dùng DNS-over-HTTPS riêng nên luôn chậm hơn `dig`"
    - "TTL của bản ghi quá thấp nên resolver bỏ qua"
    - "`/etc/hosts` có dòng ghi đè; `dig @8.8.8.8` hỏi thẳng server đó nên không thấy"
  answer: 3
  why: "`dig @server` hỏi thẳng DNS server đó, bỏ qua `/etc/hosts`; còn `curl` và app đi qua resolver hệ thống, đọc `/etc/hosts` trước. So với `getent hosts` để thấy khác biệt."
  wrong:
    - "`8.8.8.8` đã trả IP mới, tức bản ghi mới đã ra tới resolver công cộng."
    - "Mặc định `curl` dùng resolver của hệ thống; chỉ dùng DNS-over-HTTPS khi bạn truyền `--doh-url`."
    - "TTL thấp chỉ làm cache hết hạn nhanh hơn, tức thấy IP mới sớm hơn. Resolver không bỏ qua bản ghi vì TTL."
---

## Trả lời ngắn

Tên miền đi qua **nhiều lớp cache** rồi mới tới **name server gốc**. Hỏi từng lớp xem ai còn giữ IP cũ; cache giữ tới hết **TTL** (thời gian sống của bản ghi).

```mermaid
flowchart TD
  A["App, curl"] --> H["/etc/hosts"]
  H -->|"không có"| L["Cache máy: systemd-resolved"]
  L --> R["Resolver nhà mạng / VPC"]
  R --> N["Name server gốc (Route 53)"]
  D["dig @8.8.8.8"] -.->|"bỏ qua /etc/hosts"| R
```

**3 ý phải nói:**

1. `dig @server` bỏ qua `/etc/hosts`; `getent hosts` đọc.
2. Hỏi thẳng name server gốc.
3. Cache giữ IP cũ tới hết TTL.

## 1. Kiểm từng lớp bằng lệnh gì?

Giống hỏi đường: hỏi người gần nhất trước, sai thì hỏi tới tận người lập bản đồ.

```bash
getent hosts api.example.com            # đúng như app thấy, gồm /etc/hosts
dig +short api.example.com              # qua resolver đang cấu hình (Ubuntu: systemd-resolved, cũng đọc /etc/hosts)
dig api.example.com @ns-123.awsdns-15.com  # name server gốc: bản ghi thật
dig +trace api.example.com              # đi từ root xuống
```

## 2. Lớp nào hay giữ IP cũ?

- **`/etc/hosts`**: dòng ai đó thêm lúc test rồi quên.
- **Cache máy**: `resolvectl flush-caches` trên Ubuntu.
- **Resolver bên ngoài**: không xoá được, chờ hết TTL (cột thứ hai trong kết quả `dig`).
- **JVM**: mặc định chỉ cache 30 giây (`networkaddress.cache.ttl`). Thủ phạm thường là **connection pool** hay keep-alive còn giữ kết nối tới IP cũ: đặt max lifetime hoặc restart app.

## 3. Domain không phân giải được?

- `dig` trả `NXDOMAIN`: bản ghi không tồn tại, hoặc sai **hosted zone**.
- Name server của domain (`dig NS example.com`) phải trùng NS của hosted zone.
- `SERVFAIL`: thường do lỗi DNSSEC hoặc name server không trả lời.

## Câu hỏi nối tiếp

- **Sắp đổi IP thì làm gì trước?** Hạ TTL xuống 60 giây, chờ hết TTL cũ, rồi mới đổi.
- **Vì sao "lần đầu lỗi, chờ lại được"?** Kết quả không tồn tại cũng bị cache (negative cache).
- **Bẫy:** thấy `dig @8.8.8.8` đúng là kết luận "DNS ổn", quên app đọc `/etc/hosts` trước.
