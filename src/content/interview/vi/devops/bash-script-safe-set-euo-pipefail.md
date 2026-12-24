---
status: hidden
title: "Viết script Bash deploy hay backup an toàn thế nào: set -euo pipefail, quote biến, chạy lại nhiều lần không hỏng?"
level: mid
access: pro
order: 250
subtopic: linux-server
tags: [bash, linux, scripting, deployment]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [cron-vs-systemd-timer, ansible-playbook-idempotency-vs-terraform]
quiz:
  question: "Script có dòng `rm -rf $APP_DIR/*` và biến `APP_DIR` bị gõ sai tên nên rỗng. Cách nào chặn được thảm hoạ?"
  options:
    - "Chạy script bằng `sh` thay vì `bash` cho an toàn hơn"
    - "Thêm `|| true` sau lệnh `rm` để script không dừng giữa chừng"
    - "`set -u` và viết `rm -rf \"${APP_DIR:?}\"/*`: biến rỗng là dừng"
    - "Đặt script trong `/root` để chỉ root mới chạy được"
  answer: 2
  why: "`set -u` dừng khi dùng biến chưa đặt, `${APP_DIR:?}` dừng cả khi biến rỗng; không có chúng lệnh thành `rm -rf /*`, xoá sạch máy. `|| true` chỉ giấu lỗi."
  wrong:
    - "`sh` thay biến rỗng y như `bash`, lệnh vẫn thành `rm -rf /*`."
    - "`|| true` chỉ giấu mã lỗi của `rm`. Lúc đó file đã bị xoá rồi."
    - "Chỗ đặt script không đổi nội dung lệnh, và root chạy thì càng xoá được mọi thứ."
---

## Trả lời ngắn

Mở đầu bằng **`set -euo pipefail`** để lỗi là **dừng ngay**, **quote mọi biến**, và viết **idempotent** (chạy 1 lần hay 5 lần, kết quả như nhau).

| Cờ | Không có thì | Có thì |
|---|---|---|
| `-e` | lệnh lỗi, script vẫn chạy tiếp | dừng ở lệnh lỗi |
| `-u` | biến chưa đặt thành chuỗi rỗng | dừng, báo tên biến |
| `-o pipefail` | `a \| b` chỉ xét lỗi của `b` | lỗi ở `a` cũng tính |

**3 ý phải nói:**

1. `set -euo pipefail` ở dòng đầu.
2. Quote biến, chặn biến rỗng bằng `${VAR:?}`.
3. Idempotent: `mkdir -p`, `ln -sfn`, kiểm trước khi làm.

## 1. Khung script an toàn?

Giống công thức nấu ăn có ghi "thiếu trứng thì dừng", thay vì cứ nấu tiếp rồi ra món hỏng.

```bash
#!/usr/bin/env bash
set -euo pipefail
RELEASE_DIR="/opt/order-api/releases/${1:?cần version}"
mkdir -p "$RELEASE_DIR"                          # có rồi cũng không lỗi
cp app.jar "$RELEASE_DIR/"
ln -sfn "$RELEASE_DIR" /opt/order-api/current    # đổi symlink, chạy lại vẫn đúng
```

## 2. Vì sao phải quote?

- Tên file có dấu cách: `rm $f` với `f="my file"` xoá **hai** file `my` và `file`.
- Biến rỗng: `rm -rf $DIR/*` thành `rm -rf /*` (GNU `rm` chỉ từ chối đúng `/`, không cứu được `/*`).
- Kiểm bằng **ShellCheck** (công cụ đọc script, báo lỗi quote và biến) trong CI.

## 3. Idempotent nghĩa là gì trong script?

| Không idempotent | Idempotent |
|---|---|
| `mkdir /opt/app` | `mkdir -p /opt/app` |
| `echo "x" >> config` | `grep -qx "x" config \|\| echo "x" >> config` |
| `useradd app` | `id app \|\| useradd --system app` |

Script dài hơn vài chục dòng, nhiều máy: chuyển sang [Ansible](https://steelreed.com/interview/devops/ansible-playbook-idempotency-vs-terraform/).

## Câu hỏi nối tiếp

- **Dọn file tạm khi lỗi?** `trap 'rm -rf "$TMP"' EXIT`.
- **`set -e` có bẫy không?** Có: lệnh trong `if` hay sau `||` không làm dừng; đừng coi nó là xử lý lỗi đầy đủ.
- **Hai lần deploy chạy cùng lúc?** Bọc bằng `flock -n /var/lock/deploy.lock`: lần sau thoát ngay thay vì ghi đè lên nhau.
- **Bẫy:** thêm `|| true` cho "hết lỗi", che luôn lỗi thật.
