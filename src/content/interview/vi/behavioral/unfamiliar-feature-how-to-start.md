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
  question: "Được giao một tính năng bạn chưa biết cách làm. Bước đầu tiên nên làm là gì?"
  options:
    - "Hỏi senior ngay cách làm để khỏi mất thời gian"
    - "Tự mày mò im lặng tới khi xong mới báo"
    - "Chọn ngay thư viện phổ biến nhất rồi bắt tay code"
    - "Làm rõ thế nào là xong bằng tiêu chí chấp nhận, gửi lại xác nhận"
  answer: 3
  why: "Làm rõ \"xong\" trước khi tìm công nghệ, rồi mới spike có timebox. Hỏi ngay khi chưa thử và im lặng tự làm một mình là hai thái cực người phỏng vấn muốn bạn tránh."
  wrong:
    - "Hỏi khi chưa tự tìm hiểu gì làm tốn thời gian senior và cho thấy bạn chưa thử tự làm rõ bài toán."
    - "Im lặng tự làm thì đi sai hướng cũng không ai biết, tới lúc báo mới lộ là làm lệch yêu cầu."
    - "Chưa rõ thế nào là xong thì chưa biết thư viện nào hợp. Chọn theo độ phổ biến là giải khi chưa hiểu đề."
---

## Trả lời ngắn

Hỏi rõ thế nào là xong, tự thử trong một hai ngày, đề xuất cách làm cho senior duyệt, rồi chia nhỏ và báo tiến độ.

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

## 1. Làm rõ yêu cầu bằng tiêu chí chấp nhận

Ticket "Thêm xuất báo cáo PDF" chưa cho biết báo cáo dài cỡ nào, chờ bao lâu thì được, file đưa cho người dùng ra sao. Viết lại thành tiêu chí chấp nhận theo dạng Given/When/Then rồi gửi người giao việc xác nhận:

```text
Given  báo cáo có tối đa 10.000 dòng
When   người dùng bấm "Xuất PDF"
Then   trong 30 giây, file được gửi qua email
```

Nếu họ trả lời "có báo cáo tới 200.000 dòng" thì bạn vừa tránh được việc chọn nhầm cách làm.

## 2. Làm spike có timebox

Spike là làm thử có hạn chót (timebox), thường 1–2 ngày. Tiêu chí ở trên cho biết cần thử gì: lấy một hai thư viện, xuất đúng 10.000 dòng, xem có kịp 30 giây không.

Hết giờ mà vẫn kẹt thì hỏi, kể rõ đã thử gì và vướng ở đâu. Thử được rồi thì viết nửa trang: chọn cách nào, đã loại cách nào và vì sao, còn rủi ro gì. Nhờ senior đọc trước khi làm thật.

## 3. Báo sớm khi lệch quá 30%

Dự tính 5 ngày, giờ cần 7 là lệch 40%. Quá khoảng 30% thì báo ngay hôm đó, kèm lựa chọn: tuần này cho tải file trực tiếp, phần gửi email làm sau, hoặc dời ngày. Chia việc thành từng phần 1–2 ngày thì mới thấy lệch sớm như thế.

## Câu hỏi nối tiếp

- **Kẹt bao lâu thì nên hỏi?** Với một chỗ vướng nhỏ, tự thử 30–60 phút rồi hỏi, kèm những gì đã thử.
- **Không ai trong team biết công nghệ đó?** Xin spike dài hơn và chuẩn bị một phương án dự phòng đơn giản.
- **Bẫy:** Chọn thư viện phổ biến nhất rồi code luôn. Tới lúc biết yêu cầu thật thì có khi phải bỏ đi làm lại.
