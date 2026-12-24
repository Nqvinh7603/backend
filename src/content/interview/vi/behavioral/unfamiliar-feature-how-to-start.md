---
title: "Được giao một tính năng mà bạn chưa biết cách làm, bạn xử lý thế nào?"
level: junior
access: pro
order: 110
subtopic: new-work
tags: [behavioral, learning, spike]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, ramp-up-on-existing-codebase, deadline-pressure-estimate-communication]
quiz:
  question: "Được giao một tính năng bạn chưa biết cách làm. Bước đầu tiên page khuyên là gì?"
  options:
    - "Hỏi senior ngay cách làm để khỏi mất thời gian"
    - "Tự mày mò im lặng tới khi xong mới báo"
    - "Chọn ngay thư viện phổ biến nhất rồi bắt tay code"
    - "Làm rõ thế nào là xong bằng tiêu chí chấp nhận, gửi lại xác nhận"
  answer: 3
  why: "Làm rõ \"xong\" trước khi tìm công nghệ, rồi mới spike có timebox. Hỏi ngay khi chưa thử và im lặng ôm việc là hai thái cực người phỏng vấn muốn bạn tránh."
  wrong:
    - "Hỏi khi chưa tự tìm hiểu gì làm tốn thời gian senior và cho thấy bạn chưa thử tự làm rõ bài toán."
    - "Im lặng ôm việc thì đi sai hướng cũng không ai biết, tới lúc báo mới lộ là làm lệch yêu cầu."
    - "Chưa rõ thế nào là xong thì chưa biết thư viện nào hợp. Chọn theo độ phổ biến là giải khi chưa hiểu đề."
---

## Trả lời ngắn

Đừng **im lặng ôm việc**, cũng đừng **hỏi ngay khi chưa thử**: **làm rõ "xong" là gì**, **spike có timebox**, **đề xuất cách làm** cho người có kinh nghiệm duyệt, rồi **chia nhỏ, báo tiến độ sớm**.

```mermaid
flowchart TD
  D["Làm rõ xong là gì"] --> S["Spike có timebox"]
  S --> P["Bản thử nhỏ chạy được"]
  P --> R["Đề xuất, xin review"]
  R --> C["Chia nhỏ, báo tiến độ"]
  C -->|"lệch quá 30%"| B["Báo ngay, cắt phạm vi"]
```

**3 ý phải nói:**

1. Làm rõ "xong" trước.
2. Thử có giới hạn thời gian.
3. Lệch kế hoạch thì báo sớm.

## 1. Làm rõ "xong" thế nào?

Giống nhận nấu một món chưa từng nấu: hỏi trước "mấy người ăn, có ai dị ứng, mấy giờ ăn", rồi mới tìm công thức.

Viết **tiêu chí chấp nhận** dạng Given/When/Then và gửi lại người giao việc xác nhận: "Xuất báo cáo PDF, tối đa 10.000 dòng, xong trong 30 giây, gửi qua email."

## 2. Spike rồi đề xuất ra sao?

- **Spike có timebox** 1–2 ngày: đọc tài liệu, thử 1–2 thư viện, làm bản thử nhỏ chạy được.
- Hết giờ mà vẫn kẹt thì hỏi, kèm **đã thử gì, vướng ở đâu**.
- Viết **đề xuất ngắn**: cách làm, phương án khác đã loại vì sao, rủi ro. Nhờ senior duyệt trước khi làm thật.

## 3. Trong lúc làm thì sao?

- Chia thành việc nhỏ 1–2 ngày, báo tiến độ ở standup.
- Thấy lệch kế hoạch quá khoảng 30%: báo ngay, đề xuất cắt phạm vi hoặc dời ngày.

## Câu hỏi nối tiếp

- **Hỏi lúc nào là vừa?** Sau khi tự thử có giới hạn thời gian (ví dụ 30–60 phút) và ghi lại đã thử gì.
- **Không có ai biết công nghệ đó?** Spike dài hơn, đề xuất thêm phương án dự phòng đơn giản.
- **Bẫy:** chọn ngay thư viện phổ biến nhất rồi code, chưa hỏi "xong" nghĩa là gì.
