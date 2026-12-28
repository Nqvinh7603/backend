---
status: hidden
title: "User, group, chmod và chown trên Linux: cấp quyền cho app Spring Boot thế nào, vì sao không chmod 777?"
level: junior
access: pro
order: 210
subtopic: linux-server
tags: [linux, permissions, chmod, security]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [spring-boot-systemd-service, ssh-hardening-ufw-fail2ban]
quiz:
  question: "App không ghi được vào `/var/log/order-api`. Đồng nghiệp đề xuất `chmod -R 777` cho nhanh. Cách đúng là gì?"
  options:
    - "Chạy app bằng root để khỏi lo quyền thư mục"
    - "Giữ 777 vì thư mục log không chứa dữ liệu quan trọng"
    - "`chown -R app:app` thư mục đó, quyền 750 là đủ"
    - "Xoá thư mục rồi để app tự tạo lại khi khởi động"
  answer: 2
  why: "Đổi chủ thư mục sang user chạy app là đủ để ghi, người khác không đụng được. 777 cho mọi user (kể cả tiến trình bị chiếm) ghi và thay file; chạy root còn tệ hơn."
  wrong:
    - "App chạy root mà bị chiếm thì kẻ tấn công có root trên cả máy. Lỗi quyền một thư mục không đáng giá đó."
    - "777 cho mọi user và tiến trình trên máy sửa, xoá log. Log lại hay chứa dữ liệu nhạy cảm và là dấu vết khi điều tra."
    - "User `app` thường không có quyền tạo thư mục trong `/var/log`, nên xoá xong app vẫn không ghi được."
---

## Trả lời ngắn

Mỗi file có một chủ, một nhóm và quyền đọc, ghi, chạy cho từng bên. Tạo user riêng cho app rồi `chown` thư mục cho user đó.

| Số | Quyền | Dùng cho |
|---|---|---|
| `750` | chủ đủ, nhóm đọc + vào, khác không | thư mục app |
| `640` | chủ đọc ghi, nhóm đọc | file cấu hình |
| `600` | chỉ chủ đọc ghi | file secret, key SSH |

**3 ý phải nói:**

1. App chạy bằng user riêng, không root.
2. `chown` đúng chủ thay vì nới quyền.
3. 777: mọi tiến trình sửa được file.

## 1. Đổi quyền `-rw-r-----` thành số 640

Bỏ ký tự đầu, chín ký tự còn lại chia làm ba cụm: chủ, nhóm, người khác. Trong mỗi cụm `r` là 4, `w` là 2, `x` là 1, cộng lại thành một chữ số.

```bash
ls -l /opt/order-api
# -rw-r----- 1 app app  52M app.jar   → 640: app đọc ghi, nhóm app đọc
```

Ở đây chủ có `rw-` là 6, nhóm có `r--` là 4, người khác không có gì là 0.

## 2. Tạo user `app` và `chown` thư mục

```bash
sudo useradd --system --shell /usr/sbin/nologin app   # user không đăng nhập được
sudo mkdir -p /opt/order-api /var/log/order-api
sudo chown -R app:app /opt/order-api /var/log/order-api
sudo chmod 750 /opt/order-api
sudo chmod 600 /etc/order-api/app.env                  # mật khẩu DB
```

App ghi được log vì nó là chủ thư mục, không cần nới quyền cho ai. Người deploy cần vào xem thì thêm vào nhóm bằng `sudo usermod -aG app deploy`, đăng nhập lại mới có hiệu lực. Quên `a` là user đó rơi khỏi các nhóm phụ cũ, có thể mất luôn `sudo`.

## 3. Vì sao không nên dùng `chmod 777`

Với quyền 777, mọi user và mọi tiến trình trên máy đều ghi được, kể cả một service khác vừa bị chiếm. Nó chép đè `app.jar`, lần restart sau code lạ chạy bằng quyền của app và đọc được mật khẩu DB. SSH còn từ chối private key mà người khác đọc được.

## Câu hỏi nối tiếp

- **Thư mục cần quyền `x` để làm gì?** Để `cd` vào và mở file bên trong.
- **Quyền đúng mà vẫn Permission denied?** Thư mục cha thiếu `x` (xem bằng `namei -l <file>`), hoặc SELinux/AppArmor chặn.
- **Bẫy:** Gặp Permission denied mà gõ `chmod 777` là chưa biết app chạy bằng user nào. Xem `ps -o user= -p <pid>` rồi `chown` cho đúng.
