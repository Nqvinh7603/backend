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

Tên miền đi qua vài lớp cache rồi mới tới name server gốc. Hỏi từng lớp xem ai còn giữ IP cũ. TTL là thời gian một bản ghi được nằm trong cache.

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

## 1. Tìm lớp DNS còn giữ IP cũ

Route 53 đã có IP mới mà dòng `Trying` của `curl -v` vẫn là IP cũ. `curl` và app hỏi qua resolver của hệ thống, nơi `/etc/hosts` được đọc trước DNS. Chạy các lệnh dưới từ trên xuống, tới lệnh nào ra IP mới thì chỗ kẹt nằm ở lớp trước nó.

```bash
getent hosts api.example.com            # đúng như app thấy, gồm /etc/hosts
dig +short api.example.com              # qua resolver đang cấu hình (Ubuntu: systemd-resolved, cũng đọc /etc/hosts)
dig api.example.com @ns-123.awsdns-15.com  # name server gốc: bản ghi thật
dig +trace api.example.com              # đi từ root xuống
```

## 2. Xoá cache DNS ở từng lớp

Mở `/etc/hosts` trước, vì hay có dòng ai đó thêm lúc test rồi quên. Sau đó xoá cache máy, Ubuntu dùng `resolvectl flush-caches`. Resolver bên ngoài thì đành chờ, cột thứ hai của `dig` là số giây còn lại.

Nếu `getent` đã ra IP mới mà app Java vẫn gọi IP cũ, xem connection pool hoặc keep-alive: kết nối đang mở thì không hỏi lại DNS. Đặt max lifetime cho pool hoặc restart app. Cache DNS của JVM mặc định chỉ 30 giây (`networkaddress.cache.ttl`), ít khi do nó.

## 3. Lỗi NXDOMAIN và SERVFAIL

Khi `dig` không trả IP nào, đọc chữ sau `status:`

- `NXDOMAIN`: bản ghi không tồn tại, hoặc được tạo nhầm hosted zone. So `dig NS example.com` với NS của hosted zone, hai bên phải trùng.
- `SERVFAIL`: thường do lỗi DNSSEC hoặc name server không trả lời.

## Câu hỏi nối tiếp

- **Sắp đổi IP thì làm gì trước?** Hạ TTL xuống 60 giây, chờ hết TTL cũ, rồi mới đổi.
- **Vì sao vừa tạo bản ghi thì lỗi, chờ một lúc lại được?** Câu trả lời "không tồn tại" cũng bị cache (negative cache).
- **Bẫy:** Thấy `dig @8.8.8.8` ra IP mới rồi dừng ở đó thì sót dòng cũ trong `/etc/hosts`, và app vẫn gọi nhầm server.
