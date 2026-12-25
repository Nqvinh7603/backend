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

Người phỏng vấn tìm **bằng chứng bạn tự làm và hiểu**: repo **chạy bằng một lệnh**, có **test, CI xanh**, README nêu **quyết định**; CV ghi **việc + công nghệ + số**.

| Bằng chứng | Trông thế nào |
|---|---|
| Chạy được | `docker compose up`, có dữ liệu mẫu |
| Có kiểm chứng | test, CI xanh, badge trong README |
| Có tư duy | mục "Quyết định" và "Bug đã sửa" |
| Lịch sử thật | commit nhỏ, message rõ |

**3 ý phải nói:**

1. Một dự án sâu hơn năm dự án clone.
2. Mỗi dòng CV phải giải thích được.
3. Có số đo thì ghi số.

## 1. README nên có gì?

Giống hồ sơ xin việc của chính dự án: người đọc trong 2 phút phải biết nó làm gì và bạn giỏi ở đâu.

- Bài toán, sơ đồ kiến trúc nhỏ, cách chạy.
- **Quyết định**: vì sao PostgreSQL, vì sao index này, vì sao chưa cần Kafka.
- **Bug đã sửa**: triệu chứng, nguyên nhân, cách tìm, test chặn tái phát.

## 2. Dòng CV viết thế nào?

- Động từ + việc + công nghệ + kết quả: "Viết luồng refresh token xoay vòng, có test phát hiện token dùng lại".
- Ghi rõ phần của bạn trong dự án nhóm.
- Bỏ kỹ năng chỉ mới đọc qua: hỏi tới là lộ.

## Câu hỏi nối tiếp

- **Dùng AI viết code thì có sao?** Được, nếu bạn giải thích và sửa được từng phần; ghi rõ cách bạn kiểm chứng.
- **Không có kinh nghiệm đi làm?** Một pet project có deploy thật, log, test và câu chuyện debug vẫn là bằng chứng tốt.
- **Bẫy:** "Liệt kê càng nhiều công nghệ càng tốt." Mỗi chữ trên CV là một câu hỏi phỏng vấn đang chờ bạn.
