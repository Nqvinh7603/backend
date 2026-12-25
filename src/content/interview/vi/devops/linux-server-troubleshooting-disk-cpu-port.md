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

Đi từ **rẻ tới đắt**: đĩa (`df -h`), rồi CPU, RAM (`top`, `free -h`), rồi port (`ss -ltnp`). Mỗi bước tìm **tiến trình gây ra**, chưa biết vì sao thì chưa reboot.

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

## 1. Đĩa đầy thì tìm thủ phạm thế nào?

Giống tủ quần áo không đóng được: mở từng ngăn xem ngăn nào to nhất.

```bash
df -h                                    # phân vùng nào đầy
sudo du -xh /var --max-depth=1 | sort -h # thư mục nào lớn nhất
sudo journalctl --vacuum-size=500M       # cắt bớt journal
sudo lsof +L1                            # file đã xoá nhưng còn mở
```

## 2. Load cao thì xem gì?

- **Load average** (số tiến trình đang chạy, chờ CPU hoặc chờ I/O) 8 trên máy 2 core là quá tải; 8 trên 8 core là bình thường.
- `top` (bấm `P` theo CPU, `M` theo RAM) tìm tiến trình ăn nhiều nhất.
- `free -h`: cột `available` gần 0 và swap tăng là thiếu RAM; `dmesg | grep -i oom` xem có bị kill không.
- Load cao mà CPU rảnh, `wa` (chờ đĩa) cao thì nghẽn đĩa, không phải thiếu CPU.

## 3. Port đã bị chiếm?

App báo `Address already in use` khi bản cũ còn chạy hoặc service khác giữ port.

```bash
sudo ss -ltnp | grep :8080   # LISTEN ... users:(("java",pid=4123,...))
sudo lsof -i :8080           # cách khác, cùng kết quả
```

Thấy PID rồi thì dừng đúng service (`systemctl stop`), đừng `kill -9` bừa.

## Câu hỏi nối tiếp

- **Inode hết là sao?** Quá nhiều file nhỏ; `df -h` còn chỗ mà vẫn không tạo được file, xem `df -i`.
- **Chống lặp lại?** Logrotate, giới hạn journal, cảnh báo khi đĩa vượt 80%.
- **`df` báo đầy mà `du` cộng lại không tới?** File đã xoá còn mở (`lsof +L1`), hoặc dữ liệu bị che dưới một mount point.
- **Bẫy:** "Reboot là hết." Mất dấu vết, và lỗi quay lại vì gốc chưa sửa.
