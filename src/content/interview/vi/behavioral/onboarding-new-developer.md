---
title: "Bạn onboard một dev mới vào team như thế nào?"
level: mid
access: pro
order: 620
subtopic: people
tags: [onboarding, mentoring]
posts: [mentoring-cho-senior-engineer]
related: [mentoring-story-star, giving-critical-feedback-engineer]
quiz:
  question: "Bạn đo việc onboard một dev mới thành công bằng gì?"
  options:
    - "Thời gian tới PR đầu tiên lên production và mức tự chủ"
    - "Số trang tài liệu người đó đọc xong trong tuần đầu"
    - "Số giờ ngồi cùng buddy trong tháng đầu tiên"
    - "Điểm bài kiểm tra kiến thức codebase cuối tháng"
  answer: 0
  why: "Mục tiêu là người mới tự giao giá trị sớm, nên đo bằng thời gian tới PR đầu và mức tự chủ. Số tài liệu đã đọc không cho biết họ đã làm được việc hay chưa."
---

## Trả lời ngắn

Mục tiêu là người mới **tự giao giá trị càng sớm càng tốt**: môi trường chạy được **ngày đầu**, một PR nhỏ lên production **tuần đầu**, một **buddy** cố định và kế hoạch **30-60-90 ngày**.

```mermaid
flowchart TD
  N["Người mới vào"] --> B["Buddy cố định, 1:1 hằng ngày"]
  B --> E["Setup bằng một lệnh"]
  E -->|"quá 1 ngày là bug team"| F["Sửa script setup"]
  E --> T["Ticket nhỏ chọn sẵn"]
  T --> P["PR lên production"]
  P --> M["Đo: ngày tới PR đầu"]
```

**3 ý phải nói:**

1. **Ngày 1 chạy được app**, **tuần 1 có PR lên production**; setup mất quá một ngày là bug của team.
2. **Buddy cố định** (khác manager), 1:1 dày tuần đầu, kế hoạch **30-60-90 ngày** với mục tiêu rõ.
3. Đo bằng **thời gian tới PR đầu** và mức tự chủ, không bằng số tài liệu đã đọc.

## 1. Kế hoạch theo mốc thời gian?

| Mốc | Mục tiêu |
|---|---|
| Ngày 1 | Máy, quyền truy cập, chạy app local bằng một lệnh (Docker Compose / Testcontainers) |
| Tuần 1 | Một ticket nhỏ chọn sẵn đi qua đủ review, CI, deploy; 1 giờ giới thiệu kiến trúc |
| 30 ngày | Tự làm ticket cỡ vừa trong một module; on-call shadow |
| 60 ngày | Tính năng xuyên vài service; bắt đầu review PR |
| 90 ngày | Tự chủ một vùng, on-call chính thức |

Setup mất quá một ngày là **bug của team**, cần sửa.

## 2. Hỗ trợ người mới thế nào?

- **Buddy** khác manager; 1:1 ngắn mỗi ngày tuần đầu, sau đó giãn ra.
- Người mới **sửa tài liệu onboarding** khi thấy sai: vừa học vừa làm tài liệu tốt hơn cho người sau.
- **Pairing** cho phần khó: deploy, debug production.

## 3. Câu chuyện mẫu (STAR rút gọn)

> "Khi team nhận hai bạn mới, setup mất ba ngày. Mình viết lại script khởi tạo bằng Docker Compose và chọn sẵn năm ticket 'good first issue'. Hai bạn có PR lên production ngày thứ ba, và onboarding sau đó chỉ còn nửa ngày setup."

## Câu hỏi nối tiếp

- **Làm sao biết người mới đang gặp khó?** Ít hỏi, PR đầu kéo dài, im lặng trong stand-up; chủ động hỏi thay vì chờ.
- **Junior và senior onboarding khác gì?** Junior cần cấu trúc; senior cần bối cảnh và quyền quyết định.
- **Bẫy:** "Cho người mới đọc tài liệu hai tuần đầu." Học qua việc thật nhanh hơn và giữ động lực tốt hơn.

::::deep[Chọn ticket đầu tiên cho người mới]
Ticket đầu tốt: nhỏ (vài giờ tới một ngày), ít phụ thuộc, có test sẵn để bám, và **đi qua toàn bộ đường ống** từ code tới production. Mục đích không phải giá trị của tính năng mà là để người mới chạm vào review, CI, deploy, monitoring một lần, gỡ hết vướng mắc về quyền và công cụ ngay tuần đầu.
::::
