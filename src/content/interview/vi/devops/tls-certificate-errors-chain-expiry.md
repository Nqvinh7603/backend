---
status: hidden
title: "Lỗi chứng chỉ TLS: hết hạn, thiếu chain trung gian, sai tên miền. Nhận ra và sửa thế nào?"
level: mid
access: pro
order: 1620
subtopic: net-debug
tags: [tls, https, nginx, troubleshooting]
posts: [go-loi-mang-dig-curl-ss-openssl]
related: [nginx-caddy-https-lets-encrypt, dns-resolution-debug-dig-hosts-ttl]
quiz:
  question: "Chrome mở site bình thường, nhưng app Java gọi API báo `PKIX path building failed`. Nguyên nhân hay gặp nhất?"
  options:
    - "Chứng chỉ đã hết hạn từ hôm qua"
    - "Nginx chỉ gửi chứng chỉ lá (`cert.pem`), thiếu chain trung gian"
    - "Java không hỗ trợ chứng chỉ của Let's Encrypt"
    - "Firewall chặn port 443 với client Java"
  answer: 1
  why: "Trình duyệt hay tự tìm chứng chỉ trung gian còn thiếu, Java và curl thì không. Cấu hình `ssl_certificate` phải là `fullchain.pem`. Hết hạn thì Chrome cũng báo lỗi."
  wrong:
    - "Hết hạn thì Chrome cũng báo lỗi, mà ở đây Chrome vẫn mở bình thường."
    - "JDK hiện nay đã tin sẵn root của Let's Encrypt trong truststore."
    - "Bị chặn port thì lỗi là timeout hay connection refused. `PKIX` nghĩa là đã kết nối và nhận được chứng chỉ."
---

## Trả lời ngắn

Ba lỗi hay gặp: chứng chỉ hết hạn, server thiếu chain trung gian, tên miền không có trong SAN (danh sách tên của chứng chỉ).

| Triệu chứng | Nguyên nhân | Sửa |
| --- | --- | --- |
| `certificate has expired` | gia hạn tự động hỏng | sửa renew, reload Nginx |
| Chrome OK, Java/curl lỗi | thiếu chain trung gian | dùng `fullchain.pem` |
| `no alternative certificate subject name matches` | tên thiếu trong SAN | cấp lại kèm tên đó |

**3 ý phải nói:**

1. Kiểm bằng `openssl s_client` có `-servername`.
2. Trình duyệt che lỗi thiếu chain.
3. Cảnh báo trước hạn 14 ngày.

## 1. Kiểm chứng chỉ bằng `openssl s_client`

File trên đĩa đúng mà server vẫn có thể gửi bản khác, nên hỏi từ ngoài:

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null \
  | openssl x509 -noout -subject -issuer -dates -ext subjectAltName   # notAfter=Mar 1 2027 GMT
openssl s_client -connect api.example.com:443 -servername api.example.com -showcerts </dev/null
# đếm số khối BEGIN CERTIFICATE; cuối có "Verify return code: 0 (ok)"
```

Lệnh đầu cho xem hạn và SAN, lệnh sau xem chain: chỉ một khối `BEGIN CERTIFICATE` là server gửi mỗi chứng chỉ lá.

Thiếu `-servername` (SNI), server nhiều site có thể trả chứng chỉ của site khác.

## 2. Thiếu chain trung gian: Java báo `PKIX path building failed`

Chứng chỉ lá do một CA trung gian ký, và server phải gửi kèm chứng chỉ của CA đó. Chrome thấy thiếu thì tự tìm hoặc tải về, nên không lộ lỗi. Java thì dừng, curl cũng vậy: `unable to get local issuer certificate`.

Trong Nginx, trỏ `ssl_certificate` tới `/etc/letsencrypt/live/<tên>/fullchain.pem` thay cho `cert.pem`, rồi reload.

## 3. Lỗi phía client: sai giờ hoặc thiếu CA

Xem đồng hồ máy client: lệch ngày thì chứng chỉ còn hạn cũng thành "hết hạn" hay "chưa có hiệu lực". Nếu chứng chỉ do CA nội bộ ký thì phải thêm CA đó vào truststore của Java bằng `keytool -importcert`.

## Câu hỏi nối tiếp

- **Wildcard có phủ `a.b.example.com`?** Không. `*.example.com` chỉ phủ một cấp, và không phủ chính `example.com`.
- **Đã gia hạn mà client vẫn nhận bản cũ?** Nginx chưa reload, hoặc load balancer/CDN phía trước giữ bản khác. So `notAfter` của file với bản server gửi.
- **Bẫy:** Thêm `-k` hay trust-all cho app chạy được thì kẻ đứng giữa đường cũng giả được server, còn chain vẫn thiếu.
