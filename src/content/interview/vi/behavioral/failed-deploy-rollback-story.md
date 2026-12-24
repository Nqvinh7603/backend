---
status: hidden
title: "Kể về một lần deploy hỏng: bạn phát hiện, rollback và ngăn lặp lại thế nào?"
level: mid
access: pro
order: 730
subtopic: ops-stories
tags: [deployment, rollback, behavioral, star]
posts: [xu-ly-su-co-va-postmortem]
related: [blameless-postmortem-action-items, memorable-bug-debugging-story]
quiz:
  question: "Kể chuyện deploy hỏng, phần nào làm người phỏng vấn tin bạn nhất?"
  options:
    - "Bạn khẳng định từ đó tới giờ chưa từng có bản deploy nào lỗi nữa"
    - "Bạn kể chi tiết ai trong team đã viết đoạn code gây lỗi"
    - "Bạn nhấn mạnh đã thức trắng đêm để sửa cho xong bản lỗi"
    - "Bạn nói lỗi được phát hiện thế nào, rollback mất bao lâu và thay đổi nào chặn lỗi lặp lại"
  answer: 3
  why: "Người phỏng vấn muốn thấy bạn phát hiện nhanh, khôi phục có kế hoạch và sửa quy trình. Đổ lỗi, kể khổ hay hứa 'không bao giờ lỗi' đều không chứng minh điều đó."
  wrong:
    - "Không ai deploy mà không bao giờ lỗi. Nghe như bạn nói quá hoặc không theo dõi đủ để biết."
    - "Người phỏng vấn nghe ra đổ lỗi. Câu hỏi là về cách bạn phát hiện và khôi phục, không phải ai viết sai."
    - "Thức trắng đêm cho thấy không có đường rollback nhanh. Công sức không thay được quy trình."
---

## Trả lời ngắn

Kể một lần hỏng **thật** theo **STAR**: **phát hiện** bằng gì, **rollback** mất bao lâu, **thay đổi nào** chặn lỗi lặp lại. Không đổ lỗi.

```mermaid
flowchart TD
  D["Deploy bản mới"] --> A["Phát hiện: health check, 5xx"]
  A --> R["Rollback về bản trước"]
  R --> V["Kiểm metric đã ổn"]
  V --> F["Sửa quy trình, thêm test"]
```

**3 ý phải nói:**

1. Phát hiện bằng số liệu, không đợi khách báo.
2. Rollback trước, tìm nguyên nhân sau.
3. Một thay đổi cụ thể để không lặp lại.

## 1. Chọn chuyện nào?

Giống kể lần bị thủng lốp: người nghe muốn biết bạn có lốp dự phòng không và lần sau kiểm lốp thế nào.

- Lỗi có ảnh hưởng thật (trang lỗi, người dùng không đăng nhập được).
- Bạn có mặt trong lúc xử lý.
- Có bài học đã thành việc làm cụ thể.

## 2. Câu trả lời mẫu?

> **S**: bản mới lên production trên VPS (Docker Compose, Nginx); ứng dụng thiếu một biến môi trường mới, gọi API trả 500. **T**: tôi trực đợt deploy đó. **A**: health check và log 5xx báo lỗi trong vài phút; nhờ blue-green, tôi trỏ Nginx về bản cũ còn chạy, rồi báo khách đã khôi phục. **R**: lỗi kéo dài vài phút; tôi thêm bước kiểm biến môi trường bắt buộc vào pipeline trước khi chuyển traffic.

## 3. Ngăn lặp lại bằng gì?

| Nguyên nhân | Chặn bằng |
|---|---|
| Thiếu config | Kiểm biến bắt buộc trong pipeline |
| Migration phá bản cũ | Migration tương thích ngược |
| Lỗi chỉ lộ ở production | Smoke test sau deploy |

## Câu hỏi nối tiếp

- **Nếu không rollback được?** Có migration không đảo ngược thì sửa tiến (hotfix) hoặc tắt tính năng bằng feature flag.
- **Có báo khách không?** Có, ngắn gọn: ảnh hưởng, đã khôi phục lúc nào, việc sẽ làm.
- **Bẫy:** kể lỗi do người khác gây ra, hoặc chuyện không có bài học nào thành việc làm.
