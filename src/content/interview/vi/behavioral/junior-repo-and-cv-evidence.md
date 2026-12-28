---
title: "Repo GitHub và CV của một ứng viên Junior backend nên có gì để làm bằng chứng?"
level: junior
access: pro
order: 230
subtopic: project-stories
tier: extended
tags: [cv, portfolio, github, pet-project]
posts: [pet-project-api-va-trien-khai, du-an-miniwallet-vi-dien-tu]
related: [introduce-your-recent-project, your-role-in-the-project, pet-project-end-to-end-wallet]
quiz:
  question: "Dòng CV nào thuyết phục nhất với người phỏng vấn backend?"
  options:
    - "Thành thạo Java, Spring, Docker, Kafka, Redis, AWS, Kubernetes"
    - "Có kinh nghiệm làm việc nhóm và chịu được áp lực"
    - "Thêm index `(user_id, created_at)` cho API lịch sử đơn, p95 từ 800 ms xuống 90 ms"
    - "Tham gia phát triển hệ thống thương mại điện tử"
  answer: 2
  why: "Dòng đó nói rõ bạn làm gì, bằng công nghệ nào và đo được kết quả, lại mở đường cho câu hỏi sâu mà bạn trả lời được. Danh sách công nghệ dài không chứng minh gì."
  wrong:
    - "Danh sách dài kèm chữ thành thạo không có bằng chứng, và mời câu hỏi sâu ở mọi công nghệ trong đó."
    - "Câu này ai cũng viết được và không kiểm chứng được, nên người đọc bỏ qua."
    - "Tham gia không nói bạn làm phần nào, bằng gì và kết quả ra sao."
---

## Trả lời ngắn

Repo cần chạy bằng một lệnh, có test và README nêu quyết định. Mỗi dòng CV ghi việc, công nghệ và kết quả.

| Bằng chứng | Trông thế nào |
|---|---|
| Chạy được | `docker compose up`, có dữ liệu mẫu |
| Có kiểm chứng | test, CI xanh, badge trong README |
| Có suy nghĩ | mục "Quyết định" và "Bug đã sửa" |
| Lịch sử thật | commit nhỏ, message rõ |

**3 ý phải nói:**

1. Một dự án làm kỹ hơn năm bản clone.
2. Giải thích được từng dòng CV.
3. Đã đo thì ghi số.

## 1. Thử `docker compose up` trên một bản clone mới

Người phỏng vấn clone repo, chạy lệnh trong README, và app dừng vì thiếu biến `DB_PASSWORD`. Trước khi gửi CV, clone repo sang thư mục khác, làm đúng README, rồi thêm `.env.example` và dữ liệu mẫu nếu thiếu.

## 2. README ghi quyết định và bug đã sửa

Sau phần bài toán, sơ đồ nhỏ và cách chạy, thêm hai mục cho thấy bạn hiểu code của mình:

- Quyết định: vì sao dùng PostgreSQL, thêm index này, chưa cần Kafka.
- Bug đã sửa: triệu chứng, nguyên nhân, cách tìm, test chặn tái phát.

## 3. Dòng CV có việc, công nghệ và kết quả

"Tham gia phát triển hệ thống thương mại điện tử" không cho biết bạn làm gì. Dòng này thì có: "Thêm index `(user_id, created_at)` cho API lịch sử đơn, p95 từ 800 ms xuống 90 ms". Chưa có số thì ghi điều đã kiểm: "Viết luồng refresh token xoay vòng, có test phát hiện token dùng lại".

## Câu hỏi nối tiếp

- **Dùng AI viết code có sao không?** Được, nếu bạn giải thích, sửa được từng phần và nói được cách kiểm chứng.
- **Chưa đi làm thì lấy gì làm bằng chứng?** Pet project deploy thật, có log, test và một lần debug kể lại được.
- **Bẫy:** Ghi cả Kafka và Kubernetes khi mới đọc qua. Bị hỏi sâu mà không trả lời được thì các dòng khác cũng bị nghi ngờ.
