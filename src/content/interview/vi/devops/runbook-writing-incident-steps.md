---
title: "Runbook là gì, khác playbook thế nào? Viết runbook ra sao để người trực lúc 3 giờ sáng làm theo được?"
level: junior
order: 820
subtopic: sre
access: pro
tags: [runbook, incident, operations, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [small-team-alerting-uptime-on-call, rundeck-runbook-automation-acl-audit, linux-server-troubleshooting-disk-cpu-port]
quiz:
  question: "Dòng nào trong runbook giúp người trực nhất?"
  options:
    - "\"Kiểm tra server và xử lý nếu cần\""
    - "\"Chạy `df -h /`. Nếu Use% trên 90 thì sang bước 3, nếu không thì sang bước 5\""
    - "\"Hỏi anh phụ trách cũ, anh ấy biết cách\""
    - "\"Restart mọi service rồi xem có hết không\""
  answer: 1
  why: "Bước tốt có lệnh chép được, kết quả mong đợi và hướng đi tiếp. Người trực không phải đoán. Restart mọi thứ có thể làm sự cố nặng thêm và mất dấu vết."
  wrong:
    - "Không nói kiểm tra bằng lệnh gì, thế nào là bất thường, xử lý ra sao. Người trực phải tự đoán hết."
    - "Lúc 3 giờ sáng người đó có thể không nghe máy hoặc đã nghỉ việc. Runbook phải tự đủ để làm theo."
    - "Restart tất cả có thể làm sự cố nặng hơn và xoá mất dấu vết, mà vẫn không biết nguyên nhân."
---

## Trả lời ngắn

**Runbook** là các bước làm một việc đã biết kết quả. **Playbook** là cách điều tra khi chưa biết nguyên nhân. Viết sao cho người chưa từng làm vẫn theo được.

```mermaid
flowchart LR
  A["Cảnh báo"] --> P["Playbook: tìm nguyên nhân"]
  P --> R["Runbook: sửa theo bước"]
  R --> V["Kiểm lại"]
  V -->|"chưa ổn"| E["Gọi người tiếp theo"]
```

**3 ý phải nói:**

1. Mỗi bước: lệnh và kết quả mong đợi.
2. Có đường lùi và người để gọi.
3. Diễn tập, sửa sau mỗi lần dùng.

## 1. Runbook gồm những mục gì?

Như công thức nấu ăn: đủ nguyên liệu, thứ tự rõ, biết lúc nào là chín.

```text
Tên: Đĩa / của web server trên 90%
Khi nào dùng: cảnh báo DiskUsageHigh
Cần có: quyền Session Manager, sudo
Bước 1: df -h /                        mong đợi: Use% trên 90
Bước 2: sudo du -xh / | sort -h | tail  tìm thư mục lớn nhất
Bước 3: sudo journalctl --vacuum-size=500M   nếu journal lớn
Kiểm lại: df -h / dưới 80%, trang chủ trả 200
Không được: gọi người trực cấp 2 sau 15 phút
Người giữ: team hạ tầng. Lần thử cuối: ghi ngày
```

## 2. Để runbook không bị cũ?

- Để trong Git, sửa qua pull request.
- Gắn link runbook vào chính cảnh báo.
- Cho người mới làm thử trên staging; họ kẹt ở đâu thì sửa ở đó.

## 3. Khi nào nên tự động hoá?

Khi các bước đã ổn định và lặp lại thường xuyên. Chuyển dần thành script, Rundeck hoặc SSM Automation; bước nguy hiểm vẫn cần người xác nhận.

## Câu hỏi nối tiếp

- **Runbook khác postmortem?** Runbook dùng trong lúc xử lý; postmortem viết sau để không lặp lại.
- **Lệnh xoá dữ liệu ghi thế nào?** Ghi rõ cảnh báo, bước backup trước và cách quay lại.
- **Bẫy:** dán mật khẩu vào runbook. Chỉ ghi nơi lấy secret.
