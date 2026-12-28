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

SSH chỉ nhận key và cấm root, ufw (firewall của Ubuntu) chỉ mở 22, 80, 443, fail2ban khoá IP đoán sai nhiều lần. Trong lúc sửa luôn giữ một phiên SSH đang mở.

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

## 1. Chỉ cho đăng nhập SSH bằng key

Giữ nguyên cửa sổ SSH đang mở. Tạo user có sudo, chép key lên, rồi mở cửa sổ thứ hai đăng nhập thử bằng user đó. Vào được và chạy được `sudo` thì mới tắt mật khẩu. Nếu cấu hình sai, cửa sổ đầu vẫn còn để sửa.

```bash
# /etc/ssh/sshd_config.d/00-hardening.conf   (sshd lấy giá trị ĐẦU TIÊN: tên 99-... sẽ thua 50-cloud-init.conf)
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
# sudo sshd -t && sudo systemctl reload ssh   (kiểm cú pháp rồi nạp lại)
# sudo sshd -T | grep -i passwordauthentication   (phải ra "no")
```

Reload xong lại thử đăng nhập ở cửa sổ mới một lần nữa.

## 2. Mở port 22 trước khi bật ufw

Làm ngược lại là tự khoá mình ở ngoài, nên `allow OpenSSH` phải đứng trước `enable`:

```bash
sudo ufw default deny incoming
sudo ufw allow OpenSSH            # 22, làm TRƯỚC khi enable
sudo ufw allow 80,443/tcp
sudo ufw enable && sudo ufw status verbose
```

Trên EC2 còn Security Group ở ngoài máy. Một port phải được cả hai lớp cho qua thì mới vào được.

Docker là ngoại lệ cần nhớ. Nó tự ghi luật iptables, nên `-p 5432:5432` mở Postgres ra Internet dù ufw không cho. Viết `-p 127.0.0.1:5432:5432`, hoặc không publish port DB.

## 3. fail2ban đọc log và chặn IP

IP nào đăng nhập sai quá `maxretry` lần trong `findtime` thì bị chặn trong `bantime`. Cài bằng `sudo apt install fail2ban`, bật jail `[sshd]` trong `/etc/fail2ban/jail.local`, xem kết quả bằng `sudo fail2ban-client status sshd`. Đã tắt mật khẩu thì nó chủ yếu giúp log bớt rác.

## Câu hỏi nối tiếp

- **Đổi port SSH có an toàn hơn?** Bớt bot quét, không thay được key. Ubuntu 24.04 chạy sshd qua `ssh.socket`, nên sửa `Port` xong phải `systemctl daemon-reload` rồi `systemctl restart ssh.socket`.
- **Máy mới chưa có SSH key?** `ssh-keygen -t ed25519`, rồi `ssh-copy-id deploy@server`.
- **Bẫy:** Đặt tên file cấu hình là `99-hardening.conf`. sshd lấy giá trị đầu tiên nó đọc, nên `50-cloud-init.conf` của nhà cung cấp thắng và mật khẩu vẫn dùng được. Kiểm bằng `sshd -T`.
