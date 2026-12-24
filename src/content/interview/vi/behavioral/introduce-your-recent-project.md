---
title: "Bạn giới thiệu dự án gần nhất của mình thế nào?"
level: junior
access: free
order: 210
subtopic: project-stories
tags: [project, behavioral, introduction]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [your-role-in-the-project, pet-project-end-to-end-wallet, system-scale-users-rps-data]
quiz:
  question: "Được hỏi \"giới thiệu dự án gần nhất\", cách mở đầu nào tốt nhất?"
  options:
    - "Liệt kê hết công nghệ đã dùng, càng nhiều càng tốt"
    - "Một câu: dự án làm gì, cho ai; rồi mới tới kiến trúc"
    - "Kể theo dòng thời gian từ ngày đầu vào dự án"
    - "Nói về công ty và quy trình Scrum của team"
  answer: 1
  why: "Người nghe cần biết bài toán trước để hiểu các quyết định kỹ thuật. Danh sách công nghệ hay dòng thời gian làm câu trả lời dài mà không cho thấy bạn hiểu dự án."
  wrong:
    - "Danh sách công nghệ không cho biết dự án giải bài toán gì. Nghe như đọc CV chứ chưa chắc hiểu dự án."
    - "Kể theo dòng thời gian thì dài và lan man, người nghe phải chờ rất lâu mới biết dự án làm gì."
    - "Câu hỏi là về dự án. Công ty và quy trình Scrum không cho thấy sản phẩm làm gì hay bạn hiểu nó tới đâu."
---

## Trả lời ngắn

Nói trong **60–90 giây**: dự án **làm gì, cho ai**, **kiến trúc** một câu, **phần của bạn**, **một kết quả có số**. Rồi dừng để người hỏi chọn chỗ đào sâu.

```mermaid
flowchart TD
  A["Làm gì, cho ai"] --> B["Kiến trúc một câu"]
  B --> C["Phần của bạn"]
  C --> D["Một kết quả có số"]
```

**3 ý phải nói:**

1. Bài toán trước, công nghệ sau.
2. Phần mình làm, tách khỏi phần của team.
3. Một con số làm bằng chứng.

## 1. Khung 60–90 giây

- **Làm gì, cho ai** (10 giây): một câu nghiệp vụ.
- **Kiến trúc** (20 giây): các khối chính, DB, hàng đợi.
- **Phần của bạn** (30 giây): một hai việc bạn làm chính.
- **Kết quả** (15 giây): một con số hoặc bài học, rồi dừng.

## 2. Câu trả lời mẫu với MiniWallet

"Dự án gần nhất của em là MiniWallet, một ví điện tử: người dùng mở ví, nạp tiền qua cổng thanh toán và chuyển tiền cho nhau. Đây là pet project em làm một mình bằng Java 25, Spring Boot 4, PostgreSQL, Redis và Kafka. Phần em đầu tư nhất là chuyển tiền đúng khi chạy đồng thời: khoá dòng ví, Idempotency-Key và outbox. Test nghiệm thu chạy 40 lệnh chuyển đồng thời không lệch số dư."

## 3. Lỗi hay gặp

- Kể theo dòng thời gian hoặc đọc danh sách công nghệ.
- Nói quá 2 phút, người nghe mất mạch.
- Giấu chuyện đây là pet project; nói thẳng thì không ai trừ điểm.

## Câu hỏi nối tiếp

- **Vì sao dùng Kafka?** Payment và notification cần chạy tiếp khi service kia sập; event tới trễ chứ không mất.
- **Phần khó nhất là gì?** Chuyển sang câu chuyện khó khăn kỹ thuật theo STAR.
- **Bẫy:** mở đầu bằng "dự án dùng Spring Boot, React, Docker…" mà chưa nói nó giải quyết bài toán gì.
