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

Đặt `set -euo pipefail` dưới shebang để gặp lỗi là dừng, quote mọi biến, và viết sao cho chạy lại lần nữa vẫn ra cùng kết quả (idempotent).

| Cờ | Không có thì | Có thì |
|---|---|---|
| `-e` | lệnh lỗi, script vẫn chạy tiếp | dừng ở lệnh lỗi |
| `-u` | biến chưa đặt thành chuỗi rỗng | dừng, báo tên biến |
| `-o pipefail` | `a \| b` chỉ xét lỗi của `b` | lỗi ở `a` cũng tính |

**3 ý phải nói:**

1. `set -euo pipefail` ngay đầu script.
2. Chặn biến rỗng bằng `${VAR:?}`.
3. `mkdir -p`, `ln -sfn` để chạy lại được.

## 1. Dừng khi lỗi bằng `set -e` và `pipefail`

Đĩa đầy, dòng `cp` dưới đây thất bại. Thiếu `-e` thì Bash chạy tiếp, `current` trỏ sang thư mục không có file jar tử tế và app không lên được nữa. Có `-e`, script dừng ở `cp`.

```bash
#!/usr/bin/env bash
set -euo pipefail
RELEASE_DIR="/opt/order-api/releases/${1:?cần version}"
mkdir -p "$RELEASE_DIR"                          # có rồi cũng không lỗi
cp app.jar "$RELEASE_DIR/"
ln -sfn "$RELEASE_DIR" /opt/order-api/current    # đổi symlink, chạy lại vẫn đúng
```

Với `pg_dump shop | gzip > shop.sql.gz`, `pg_dump` hỏng mà `gzip` vẫn thành công, nên thiếu `pipefail` là cả dòng được tính là ổn.

## 2. Chặn biến rỗng trong lệnh `rm -rf`

Khi `DIR` rỗng, `rm -rf $DIR/*` thành `rm -rf /*`. GNU `rm` chỉ từ chối đúng `/`, không cứu được `/*`. `set -u` bắt biến chưa đặt, còn `"${DIR:?}"/*` bắt cả biến đã đặt mà rỗng.

Thiếu quote cũng xoá nhầm: `f="my file"` rồi `rm $f` là xoá hai file `my` và `file`. ShellCheck trong CI bắt được những chỗ này.

## 3. Viết script idempotent

Deploy đứt giữa chừng thì phải chạy lại được:

| Chạy lại là hỏng | Chạy lại được |
|---|---|
| `mkdir /opt/app` | `mkdir -p /opt/app` |
| `echo "x" >> config` | `grep -qx "x" config \|\| echo "x" >> config` |
| `useradd app` | `id app \|\| useradd --system app` |

Nhiều máy thì chuyển sang [Ansible](https://steelreed.com/interview/devops/ansible-playbook-idempotency-vs-terraform/).

## Câu hỏi nối tiếp

- **Dọn file tạm khi lỗi?** `trap 'rm -rf "$TMP"' EXIT`.
- **`set -e` bỏ sót lỗi nào?** Lỗi của lệnh trong điều kiện `if` hay đứng trước `||`.
- **Hai lần deploy chạy cùng lúc?** Bọc bằng `flock -n /var/lock/deploy.lock`.
- **Bẫy:** Thêm `|| true` là giấu luôn lỗi thật, tới lúc cần bản backup mới biết nó hỏng.
