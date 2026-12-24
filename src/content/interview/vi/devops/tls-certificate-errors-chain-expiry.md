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

Ba lỗi hay gặp: chứng chỉ **hết hạn**, **thiếu chain trung gian**, và **tên miền không có trong SAN** (danh sách tên được bảo vệ). Một lệnh `openssl s_client` thấy cả ba.

| Triệu chứng | Nguyên nhân | Sửa |
| --- | --- | --- |
| `certificate has expired` | gia hạn tự động hỏng | sửa renew, reload Nginx |
| Chrome OK, Java/curl lỗi | thiếu chain trung gian | dùng `fullchain.pem` |
| `no alternative certificate subject name matches` | tên thiếu trong SAN | cấp lại kèm tên đó |

**3 ý phải nói:**

1. Kiểm bằng `openssl s_client` có `-servername`.
2. Trình duyệt che lỗi thiếu chain.
3. Cảnh báo trước hạn 14 ngày.

## 1. Kiểm chứng chỉ bằng lệnh gì?

Giống kiểm hộ chiếu: xem hạn, xem tên, xem dấu của cơ quan cấp.

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null \
  | openssl x509 -noout -subject -issuer -dates   # notAfter=Mar 1 2027 GMT
openssl s_client -connect api.example.com:443 -servername api.example.com -showcerts </dev/null
# đếm số khối BEGIN CERTIFICATE; cuối có "Verify return code: 0 (ok)"
```

## 2. Vì sao Chrome không lỗi mà app lỗi?

- Chrome nhớ và tự tải chứng chỉ trung gian còn thiếu.
- Java báo `PKIX path building failed`, curl báo `unable to get local issuer certificate`.
- Sửa: Nginx `ssl_certificate /etc/letsencrypt/live/<tên>/fullchain.pem;` (không phải `cert.pem`).

## 3. Còn nguyên nhân nào khác?

- **Thiếu `-servername`** (SNI): server trả chứng chỉ mặc định của site khác.
- **Đồng hồ máy sai**: chứng chỉ "chưa có hiệu lực" hoặc "hết hạn" dù còn hạn.
- **CA nội bộ**: import vào truststore của Java bằng `keytool -importcert`.

## Câu hỏi nối tiếp

- **Chặn hết hạn bất ngờ?** Uptime check đọc ngày `notAfter`, cảnh báo khi còn 14 ngày.
- **Wildcard có phủ `a.b.example.com`?** Không: `*.example.com` chỉ phủ một cấp, và không phủ chính `example.com`.
- **Đã gia hạn mà client vẫn nhận chứng chỉ cũ?** Nginx chưa reload, hoặc load balancer/CDN phía trước giữ bản khác. So `notAfter` của file trên đĩa với bản server trả về.
- **Bẫy:** tắt kiểm chứng chỉ trong app (`-k`, trust-all) cho "chạy được"; lỗi chain vẫn còn, kẻ nghe lén vào được.
