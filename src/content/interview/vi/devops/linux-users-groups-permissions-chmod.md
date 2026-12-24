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

File có **chủ (user)**, **nhóm (group)** và quyền **r/w/x** cho chủ, nhóm, người khác. Cho app **user riêng**, `chown` thư mục cho user đó; **777** là ai cũng ghi được.

| Số | Quyền | Dùng cho |
|---|---|---|
| `750` | chủ đủ, nhóm đọc + vào, khác không | thư mục app |
| `640` | chủ đọc ghi, nhóm đọc | file cấu hình |
| `600` | chỉ chủ đọc ghi | file secret, key SSH |

**3 ý phải nói:**

1. App chạy bằng user riêng, không root.
2. `chown` đúng chủ thay vì nới quyền.
3. 777: mọi tiến trình sửa được file.

## 1. Đọc quyền thế nào?

Giống chìa khoá phòng trọ: chủ nhà (user) có chìa đủ, người cùng nhà (group) chỉ vào xem, người lạ (others) không có chìa. Mỗi chữ số là tổng: **r**ead = 4, **w**rite = 2, e**x**ecute = 1.

```bash
ls -l /opt/order-api
# -rw-r----- 1 app app  52M app.jar   → 640: app đọc ghi, nhóm app đọc
```

## 2. Tạo user cho app và cấp quyền?

```bash
sudo useradd --system --shell /usr/sbin/nologin app   # user không đăng nhập được
sudo mkdir -p /opt/order-api /var/log/order-api
sudo chown -R app:app /opt/order-api /var/log/order-api
sudo chmod 750 /opt/order-api
sudo chmod 600 /etc/order-api/app.env                  # mật khẩu DB
```

Người deploy được thêm vào nhóm: `sudo usermod -aG app deploy` (thiếu `-a` là mất các nhóm cũ; đăng nhập lại mới có hiệu lực).

## 3. Vì sao 777 nguy hiểm?

- Mọi user và mọi tiến trình đều **sửa được** file, kể cả tiến trình bị hacker chiếm.
- Ai đó thay `app.jar` là code lạ chạy bằng quyền của app.
- SSH từ chối key nếu file key quá rộng quyền; nhiều công cụ cũng vậy.

## Câu hỏi nối tiếp

- **`sudo` khác đăng nhập root?** `sudo` cho từng lệnh, có log ai chạy gì; root đăng nhập thẳng thì không biết ai.
- **Thư mục cần quyền `x` để làm gì?** Để đi vào (`cd`) và mở file bên trong.
- **Quyền đúng mà vẫn Permission denied?** Thư mục cha thiếu `x` (`namei -l <file>`), hoặc SELinux/AppArmor chặn.
- **Bẫy:** "Lỗi Permission denied thì `chmod 777` cho xong." Tìm đúng user đang chạy (`ps -o user= -p <pid>`) rồi `chown`.
