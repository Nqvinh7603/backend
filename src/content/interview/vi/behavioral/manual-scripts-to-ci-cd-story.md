---
status: hidden
title: "Kể về lần bạn chuyển team từ deploy bằng script tay sang CI/CD: làm từng bước thế nào, thuyết phục team ra sao?"
level: mid
access: pro
order: 710
subtopic: ops-stories
tags: [ci-cd, behavioral, deployment, star]
posts: []
related: [biggest-technical-challenge-star, what-would-you-change-in-hindsight]
quiz:
  question: "Team đang deploy bằng script chạy trên laptop. Cách chuyển sang CI/CD ít rủi ro nhất là gì?"
  options:
    - "Viết lại toàn bộ hạ tầng bằng Kubernetes rồi chuyển một lần cho cả hệ thống"
    - "Bắt cả team ngừng deploy hai tuần để dựng pipeline hoàn chỉnh trước"
    - "Đưa script cũ vào pipeline cho môi trường dev trước, chạy song song, rồi mới tới production"
    - "Giữ script trên laptop, chỉ thêm bước gửi thông báo Slack sau khi deploy"
  answer: 2
  why: "Đi từng bước, bắt đầu từ môi trường ít rủi ro và giữ đường lui, thì team thấy lợi ích mà không bị chặn việc. Chuyển một lần hay dừng deploy đều tăng rủi ro."
  wrong:
    - "Đổi cả hạ tầng lẫn cách deploy cùng lúc thì khi hỏng không biết do đâu, và không còn đường lui."
    - "Hai tuần không deploy là chặn cả việc sửa lỗi gấp, và team chỉ thấy cái giá mà chưa thấy lợi ích."
    - "Deploy vẫn phụ thuộc một cái laptop và một người. Thông báo Slack không phải CI/CD."
---

## Trả lời ngắn

Kể theo STAR: script tay gây ra vấn đề gì, chuyển từng môi trường ra sao, kết quả đo được là gì.

```mermaid
flowchart TD
  A["Script trên laptop"] --> B["Đưa script vào pipeline"]
  B --> C["Chạy cho dev, UAT"]
  C --> D["Production: nút duyệt tay"]
  D --> E["Bỏ script cũ"]
```

**3 ý phải nói:**

1. Vấn đề cụ thể của cách cũ.
2. Chuyển từng môi trường, có đường lui.
3. Kết quả đo được và bài học.

## 1. Vấn đề của deploy bằng script tay

Production có lỗi gấp đúng hôm người giữ script nghỉ phép, mà script chỉ chạy được trên laptop của họ, đúng phiên bản công cụ ở đấy. Người khác mượn chạy, quên một bước là hỏng. Không ai chắc production đang ở commit nào.

Mở bằng một chuyện như vậy của team bạn.

## 2. Chuyển từng môi trường sang CI/CD

Bê nguyên script cũ vào pipeline và chỉ chạy cho dev. Cách cũ vẫn giữ song song, pipeline trục trặc thì quay về được ngay. Dev ổn rồi tới UAT, sau cùng mới tới production, có nút duyệt tay.

Muốn team theo thì nhắc lại một lần deploy hỏng và số giờ đã mất vì nó. Chuyện đó dễ thuyết phục hơn giới thiệu công cụ mới.

## 3. Câu trả lời mẫu về CI/CD

> Dự án có dev, UAT và production trên VPS, deploy bằng script từ laptop, và tôi được giao làm cho việc deploy lặp lại được. Tôi đưa script vào GitHub Actions cho dev, chạy song song cách cũ một tuần, rồi tới UAT. Production có nút duyệt tay, image tag theo commit. Từ đó ai trong team cũng deploy được, rollback là chạy lại bản trước. Dự án sau tôi làm hơn 60 bản phát hành qua GitLab CI lên AWS.

## Câu hỏi nối tiếp

- **Có ai phản đối không?** Có; tôi giữ script cũ làm đường lui đến khi pipeline chạy ổn nhiều lần.
- **Secret để đâu?** Trong biến bí mật của CI, không ở repo hay trên laptop.
- **Bẫy:** Sa vào YAML với runner mà quên nói cách cũ gây ra vấn đề gì. Người nghe không thấy việc này đáng làm.
