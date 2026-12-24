---
status: hidden
title: "Nhận một VPS mới: khoá SSH, bật firewall ufw và fail2ban thế nào để không tự khoá mình ở ngoài?"
level: mid
access: pro
order: 260
subtopic: linux-server
tags: [linux, ssh, firewall, security]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [linux-users-groups-permissions-chmod, aws-vpc-subnet-security-group, docker-port-mapping-publish]
quiz:
  question: "VPS bật ufw chỉ cho 22, 80, 443. App Docker chạy `-p 5432:5432` cho Postgres. Từ Internet có vào được 5432 không?"
  options:
    - "Không, ufw chặn mọi port chưa được `allow`"
    - "Có: Docker tự thêm luật iptables, đi vòng qua ufw"
    - "Không, Docker chỉ mở port trong mạng nội bộ của container"
    - "Có, nhưng chỉ khi chạy container bằng user root"
  answer: 1
  why: "Docker ghi luật NAT riêng nên port publish ra `0.0.0.0` vượt qua ufw. Bind `127.0.0.1:5432:5432` hoặc không publish port DB là cách chặn đúng."
  wrong:
    - "Đúng với port do process trên host mở. Port Docker publish đi qua luật NAT riêng, ufw không thấy."
    - "`-p 5432:5432` publish port ra mọi interface của host, không chỉ mạng container."
    - "Publish port do Docker daemon làm, không phụ thuộc user chạy bên trong container."
---

## Trả lời ngắn

Ba lớp: **SSH chỉ bằng key**, **cấm root**; **ufw** (firewall của Ubuntu) chỉ mở 22, 80, 443; **fail2ban** khoá IP đoán sai nhiều lần. Khi sửa, giữ **một phiên SSH đang mở**.

```mermaid
flowchart TD
  K["Thêm key, user có sudo"] --> T["Thử đăng nhập ở cửa sổ 2"]
  T --> S["Tắt mật khẩu, cấm root"]
  S --> U["ufw: allow OpenSSH, 80, 443"]
  U --> F["fail2ban: jail sshd"]
```

**3 ý phải nói:**

1. Key thay mật khẩu, cấm root.
2. Firewall chặn mặc định, mở từng port.
3. Thử ở phiên thứ hai trước.

## 1. Khoá SSH thế nào?

Giống đổi khoá cửa: thử chìa mới mở được rồi mới vứt chìa cũ.

```bash
# /etc/ssh/sshd_config.d/00-hardening.conf   (sshd lấy giá trị ĐẦU TIÊN: tên 99-... sẽ thua 50-cloud-init.conf)
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
# sudo sshd -t && sudo systemctl reload ssh   (kiểm cú pháp rồi nạp lại)
# sudo sshd -T | grep -i passwordauthentication   (phải ra "no")
```

## 2. Mở port nào?

```bash
sudo ufw default deny incoming
sudo ufw allow OpenSSH            # 22, làm TRƯỚC khi enable
sudo ufw allow 80,443/tcp
sudo ufw enable && sudo ufw status verbose
```

Trên EC2 còn **Security Group** ở ngoài máy; hai lớp nên khớp nhau.

## 3. fail2ban làm gì?

- Đọc log đăng nhập, IP sai quá `maxretry` lần trong `findtime` bị chặn `bantime`.
- Cài: `sudo apt install fail2ban`, bật jail `[sshd]` trong `/etc/fail2ban/jail.local`.
- Xem: `sudo fail2ban-client status sshd`.
- Đã tắt mật khẩu thì fail2ban chủ yếu giảm rác log, lớp chính vẫn là key.

## Câu hỏi nối tiếp

- **Đổi port SSH có an toàn hơn?** Bớt bot quét, không thay được key. Ubuntu 24.04 chạy sshd qua `ssh.socket`: sửa `Port` xong phải `systemctl daemon-reload` rồi `systemctl restart ssh.socket`.
- **Không có SSH key trên máy mới?** `ssh-keygen -t ed25519`, rồi `ssh-copy-id deploy@server`.
- **Đã tắt mật khẩu mà vẫn đăng nhập được bằng mật khẩu?** sshd lấy giá trị đầu tiên nó đọc; file `50-cloud-init.conf` của nhà cung cấp đứng trước file `99-...`. Đặt tên `00-...`, kiểm bằng `sshd -T`.
- **Bẫy:** tin ufw chặn hết, trong khi Docker `-p 5432:5432` đi vòng qua ufw; bind `127.0.0.1`.
