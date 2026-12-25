---
status: hidden
title: "Dựng HTTPS cho nhiều subdomain bằng Nginx + Let's Encrypt hoặc Caddy: chuyển HTTP sang HTTPS và tự gia hạn chứng chỉ thế nào?"
level: mid
access: pro
order: 430
subtopic: proxy
tier: extended
tags: [nginx, caddy, tls, lets-encrypt]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [nginx-in-front-of-spring-boot, reverse-proxy-vs-forward-proxy, ssh-hardening-ufw-fail2ban]
quiz:
  question: "Chứng chỉ Let's Encrypt cấp bằng certbot cho `api.example.com` hết hạn sau 90 ngày dù đã bật tự gia hạn. Nguyên nhân hay gặp nhất?"
  options:
    - "Let's Encrypt không cho gia hạn, phải xin chứng chỉ mới bằng tay"
    - "Nginx phải khởi động lại mỗi ngày để đọc chứng chỉ mới"
    - "Chứng chỉ miễn phí chỉ gia hạn được khi mua thêm gói trả phí"
    - "Firewall đã đóng port 80 nên bước xác minh HTTP-01 thất bại"
  answer: 3
  why: "HTTP-01 xác minh qua port 80; đóng 80 là gia hạn lỗi âm thầm. Chạy `certbot renew --dry-run` để thấy lỗi. Redirect 80 sang 443 thì được, đóng hẳn 80 thì không."
  wrong:
    - "Let's Encrypt cho gia hạn tự động; `certbot renew` chạy theo lịch chính là để làm việc đó."
    - "Chỉ cần `reload` Nginx sau mỗi lần gia hạn thành công, không cần restart hằng ngày."
    - "Let's Encrypt miễn phí cả cấp lẫn gia hạn, không có gói trả phí nào."
---

## Trả lời ngắn

**Let's Encrypt** cấp chứng chỉ TLS miễn phí, hạn **90 ngày**, xác minh domain qua **port 80**. Nginx dùng **certbot** xin và gia hạn; **Caddy** tự làm hết. Port 80 chỉ còn **redirect 301**.

| | Nginx + certbot | Caddy 2 |
|---|---|---|
| Xin chứng chỉ | `certbot --nginx -d ...` | tự động khi thấy domain |
| Gia hạn | `certbot.timer` | tự động |
| HTTP → HTTPS | `return 301` | tự động |

**3 ý phải nói:**

1. Mở port 80 cho bước xác minh.
2. Gia hạn tự động, kiểm bằng `--dry-run`.
3. Mỗi subdomain một khối `server`.

## 1. Với Nginx làm thế nào?

Giống làm lại căn cước: cơ quan cấp phải kiểm bạn đang ở đúng địa chỉ (port 80) mới cấp.

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d api.example.com -d admin.example.com
systemctl list-timers | grep certbot   # timer gia hạn đã có
sudo certbot renew --dry-run           # thử gia hạn
```

certbot sửa sẵn `server` 443 và thêm khối 80 với `return 301 https://$host$request_uri;`. Let's Encrypt đã công bố rút hạn chứng chỉ xuống 64 ngày (2/2027) rồi 45 ngày (2/2028): gia hạn bắt buộc phải tự động.

## 2. Với Caddy gọn hơn?

```text
api.example.com {
    reverse_proxy localhost:8080
}
admin.example.com {
    reverse_proxy localhost:8081
}
```

Caddy tự xin, tự gia hạn, tự redirect. Đổi lại: ít người quen hơn Nginx, cấu hình nâng cao ít ví dụ hơn.

## 3. Kiểm sau khi bật?

- `curl -I http://api.example.com` trả `301` về `https://`.
- `openssl s_client -connect api.example.com:443 -servername api.example.com` xem ngày hết hạn.
- Spring Boot đọc `X-Forwarded-Proto`, xem [Nginx trước Spring Boot](https://steelreed.com/interview/devops/nginx-in-front-of-spring-boot/).

## Câu hỏi nối tiếp

- **Wildcard `*.example.com`?** Cần xác minh DNS-01 (tạo bản ghi TXT), không dùng HTTP-01 được.
- **Thử nhiều lần bị chặn?** Let's Encrypt giới hạn số lần cấp; thử với `--staging` trước.
- **Đã gia hạn mà trình duyệt vẫn báo hết hạn?** Nginx còn giữ chứng chỉ cũ trong RAM. Xin bằng `certonly` thì thêm `--deploy-hook "systemctl reload nginx"`.
- **Bẫy:** đóng port 80 "cho an toàn", ba tháng sau chứng chỉ hết hạn.
