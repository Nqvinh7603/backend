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

Let's Encrypt cấp chứng chỉ miễn phí, hạn 90 ngày. Nginx cần certbot để xin và gia hạn, Caddy tự làm cả hai. Port 80 vẫn mở để xác minh domain và redirect 301.

| | Nginx + certbot | Caddy 2 |
|---|---|---|
| Xin chứng chỉ | `certbot --nginx -d ...` | tự động khi thấy domain |
| Gia hạn | `certbot.timer` | tự động |
| HTTP → HTTPS | `return 301` | tự động |

**3 ý phải nói:**

1. Mở port 80 cho bước xác minh.
2. Gia hạn tự động, kiểm bằng `--dry-run`.
3. Mỗi subdomain một khối `server`.

## 1. Certbot xin chứng chỉ cho Nginx qua port 80

Khi bạn chạy certbot cho `api.example.com`, Let's Encrypt gọi vào domain đó ở port 80 để tìm mã certbot vừa đặt. Thấy đúng mã thì mới cấp chứng chỉ. Cách kiểm này gọi là HTTP-01, cần DNS trỏ đúng và firewall mở port 80.

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d api.example.com -d admin.example.com
systemctl list-timers | grep certbot   # timer gia hạn đã có
sudo certbot renew --dry-run           # thử gia hạn
```

Certbot tự thêm chứng chỉ vào khối `server` 443 và tạo redirect 301 ở port 80. Gia hạn cũng cần xác minh, nên port 80 phải mở lâu dài. Hạn chứng chỉ sẽ rút xuống 64 ngày (2/2027) rồi 45 ngày (2/2028).

## 2. Caddyfile cho hai subdomain

```text
api.example.com {
    reverse_proxy localhost:8080
}
admin.example.com {
    reverse_proxy localhost:8081
}
```

Caddy đọc tên domain trong file rồi tự xin, gia hạn và redirect. Máy mới, cấu hình đơn giản thì nên chọn Caddy; team đã quen Nginx thì giữ Nginx.

## 3. Kiểm redirect và ngày hết hạn

- `curl -I http://api.example.com` phải trả `301` về `https://`.
- `openssl s_client -connect api.example.com:443 -servername api.example.com` cho xem ngày hết hạn.
- Spring Boot phải đọc `X-Forwarded-Proto`, xem [Nginx trước Spring Boot](https://steelreed.com/interview/devops/nginx-in-front-of-spring-boot/).

## Câu hỏi nối tiếp

- **Chứng chỉ wildcard `*.example.com`?** Phải xác minh bằng DNS-01, tức tạo bản ghi TXT.
- **Thử nhiều lần rồi bị chặn?** Số lần cấp có giới hạn, nên thử với `--staging` trước.
- **Đã gia hạn mà trình duyệt vẫn báo hết hạn?** Nginx còn giữ chứng chỉ cũ trong RAM. Nếu xin bằng `certonly`, thêm `--deploy-hook "systemctl reload nginx"`.
- **Bẫy:** Đóng hẳn port 80 thì HTTPS vẫn chạy, nhưng gia hạn lỗi âm thầm tới ngày chứng chỉ hết hạn.
