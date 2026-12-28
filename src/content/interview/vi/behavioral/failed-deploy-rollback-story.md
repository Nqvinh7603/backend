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

Kể một lần hỏng thật theo STAR: phát hiện bằng gì, rollback mất bao lâu, thay đổi nào chặn lỗi lặp lại.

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

## 1. Câu trả lời mẫu: rollback với blue-green

Câu mẫu, còn chuyện thì phải là của bạn:

> Đợt đó tôi trực deploy một bản mới lên VPS chạy Docker Compose và Nginx. Vài phút sau, health check và log cùng báo 5xx. Nhờ blue-green, bản cũ vẫn còn chạy, nên tôi trỏ Nginx về đó, xem 5xx hết hẳn rồi báo khách đã khôi phục. Sau đó mới tìm nguyên nhân: ứng dụng thiếu một biến môi trường mới. Lỗi kéo dài vài phút. Tôi thêm bước kiểm biến bắt buộc vào pipeline, chạy trước khi chuyển traffic.

STAR là bối cảnh, nhiệm vụ, hành động, kết quả. Không cần đọc tên từng phần.

## 2. Chọn lần hỏng bạn trực tiếp xử lý

Lấy lần có ảnh hưởng thật, như trang báo lỗi hay user không đăng nhập được. Người phỏng vấn sẽ hỏi tiếp ai thấy lỗi trước, bạn gõ lệnh gì, sao biết đã ổn. Chuyện nghe kể lại thì bạn không trả lời được. Nhớ cả số phút rollback.

## 3. Sửa quy trình để lỗi không lặp lại

Kể một bước máy tự chạy, "lần sau cẩn thận hơn" không tính.

| Nguyên nhân | Chặn bằng |
|---|---|
| Thiếu config | Kiểm biến bắt buộc trong pipeline |
| Migration phá bản cũ | Migration tương thích ngược |
| Lỗi chỉ lộ ở production | Smoke test sau deploy |

## Câu hỏi nối tiếp

- **Nếu không rollback được?** Có migration không đảo ngược thì sửa tiến (hotfix) hoặc tắt tính năng bằng feature flag.
- **Có báo khách không?** Có, ngắn gọn: ảnh hưởng, đã khôi phục lúc nào, việc sẽ làm.
- **Bẫy:** Vừa mở lời đã nói ai viết đoạn code lỗi thì người nghe chỉ nhớ bạn đổ lỗi.
