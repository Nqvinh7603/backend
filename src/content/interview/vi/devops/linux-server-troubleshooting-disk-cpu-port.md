---
status: hidden
title: "Server Linux có vấn đề: đĩa đầy, load cao, port đã bị chiếm. Bạn kiểm tra theo thứ tự nào, bằng lệnh gì?"
level: junior
access: pro
order: 230
subtopic: linux-server
tier: core
tags: [linux, troubleshooting, disk, cpu]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [spring-boot-systemd-service, logs-metrics-traces-incident-debug]
quiz:
  question: "`df -h` báo `/` đầy 100%, bạn đã xoá file log 5 GB nhưng đĩa vẫn đầy. Nguyên nhân hay gặp nhất là gì?"
  options:
    - "Linux cần khởi động lại mới tính lại dung lượng đã xoá"
    - "`df` đếm cả thùng rác, phải dọn thêm thư mục `.Trash`"
    - "File log nằm ở ổ khác nên xoá không ảnh hưởng `/`"
    - "Tiến trình vẫn đang mở file đã xoá; `lsof +L1` sẽ thấy nó"
  answer: 3
  why: "Xoá file đang mở chỉ gỡ tên; dung lượng chỉ được trả khi tiến trình đóng file. `lsof +L1` liệt kê file đã xoá còn mở; restart tiến trình (hoặc truncate thay vì xoá) là xong, không cần reboot."
  wrong:
    - "Dung lượng được trả ngay khi tiến trình cuối cùng đóng file, không cần reboot."
    - "`df` đọc số block đã dùng của filesystem, và `rm` trên server xoá thẳng, không qua thùng rác."
    - "Có thể xảy ra nhưng hiếm hơn: `/var/log` thường nằm ngay trên `/`, còn file bị giữ mở mới là ca kinh điển."
---

## Trả lời ngắn

Xem đĩa trước (`df -h`), rồi CPU, RAM (`top`, `free -h`), cuối cùng là port (`ss -ltnp`). Chưa biết tiến trình nào gây ra thì chưa reboot.

```mermaid
flowchart TD
  A["Báo lỗi: chậm, 502, không ghi được"] --> D["df -h: đĩa, df -i: inode"]
  D --> L["uptime, top: load, CPU, RAM"]
  L --> P["ss -ltnp: ai giữ port"]
  P --> J["journalctl -u app: lỗi gì"]
```

**3 ý phải nói:**

1. Đĩa đầy làm hỏng app, DB, log.
2. Load so với số core (`nproc`).
3. Tìm PID rồi mới xử lý.

## 1. Tìm file chiếm đĩa bằng `df`, `du`, `lsof`

Đĩa hết chỗ thì DB và app không ghi được, và lỗi hiện ra ở đủ nơi chẳng liên quan. Vì vậy xem đĩa trước. Bốn lệnh này đi từ phân vùng tới thứ đang chiếm chỗ:

```bash
df -h                                    # phân vùng nào đầy
sudo du -xh /var --max-depth=1 | sort -h # thư mục nào lớn nhất
sudo journalctl --vacuum-size=500M       # cắt bớt journal
sudo lsof +L1                            # file đã xoá nhưng còn mở
```

Xoá một file log 5 GB mà `df` không giảm thì chạy lệnh cuối. Tiến trình còn mở file thì chỗ đó chưa được trả, phải restart nó.

## 2. Đọc load average theo số core

Load cao hay không còn tuỳ số core. Load average đếm tiến trình đang chạy, chờ CPU hoặc chờ đĩa, nên 8 trên máy 2 core là quá tải, trên máy 8 core thì vừa đủ.

Mở `top`, bấm `P` để xếp theo CPU, `M` để xếp theo RAM. Nếu CPU rảnh mà `wa` cao thì máy đang chờ đĩa, thêm core không giúp gì. Còn `free -h` có cột `available` gần 0 là thiếu RAM, xem tiếp `dmesg | grep -i oom` để biết kernel đã kill tiến trình nào chưa.

## 3. Sửa lỗi `Address already in use`

Thường là bản cũ chưa tắt, hoặc service khác đã giữ port.

```bash
sudo ss -ltnp | grep :8080   # LISTEN ... users:(("java",pid=4123,...))
sudo lsof -i :8080           # cách khác, cùng kết quả
```

Có PID 4123 thì tìm service của nó và `systemctl stop`. `kill -9` làm app không kịp đóng kết nối, và systemd có thể bật nó lại ngay.

## Câu hỏi nối tiếp

- **`df -h` còn chỗ mà không tạo được file?** Hết inode vì quá nhiều file nhỏ, xem `df -i`.
- **`df` báo đầy mà `du` cộng lại không tới?** File đã xoá còn mở, hoặc dữ liệu nằm khuất dưới một mount point.
- **Bẫy:** Reboot ngay thì máy chạy lại được, nhưng mất dấu vết và vài hôm sau lỗi quay lại.
