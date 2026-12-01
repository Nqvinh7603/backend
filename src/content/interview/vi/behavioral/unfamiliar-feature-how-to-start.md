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
---

## Trả lời ngắn

Người phỏng vấn muốn thấy bạn **không im lặng ôm việc** và cũng **không hỏi ngay khi chưa thử**: **làm rõ "xong" là gì** → **spike có timebox** → **đề xuất cách làm** cho người có kinh nghiệm duyệt → **chia nhỏ, báo tiến độ sớm**.

```mermaid
flowchart TD
  D["Làm rõ xong là gì"] --> S["Spike có timebox"]
  S --> P["Bản thử nhỏ chạy được"]
  P --> R["Đề xuất, xin review"]
  R --> C["Chia nhỏ, báo tiến độ"]
  C -->|"lệch quá 30%"| B["Báo ngay, cắt phạm vi"]
```

**3 ý phải nói:**

1. **Làm rõ "xong"** trước khi tìm công nghệ: viết tiêu chí chấp nhận Given / When / Then, gửi lại xác nhận.
2. **Spike có timebox** (nửa ngày đến một ngày): code tương tự trong repo trước, tài liệu chính thức sau, có **bản thử chạy được**.
3. Kẹt 30–60 phút thì **hỏi kèm cái đã thử**; quyết định khó đảo ngược thì **xin review trước khi code**.

## 1. Bắt đầu từ đâu?

- **Hỏi "xong" nghĩa là gì**: input, output, trường hợp lỗi, ai dùng, deadline thật.
- **Viết lại yêu cầu** thành vài tiêu chí chấp nhận (Given / When / Then) và gửi lại cho người giao việc xác nhận.
- Hiểu sai yêu cầu tốn kém hơn nhiều so với chưa biết công nghệ.

## 2. Tìm hiểu thế nào cho nhanh mà không lan man?

- **Đặt timebox**: ví dụ nửa ngày đến một ngày cho spike, hết giờ thì báo kết quả dù dở dang.
- Thứ tự nguồn: **code tương tự trong repo** → **tài liệu chính thức** → issue tracker của thư viện → blog.
- **Làm một bản thử nhỏ** chạy được (một test, một endpoint giả) để biết chỗ khó thật nằm ở đâu.

## 3. Khi nào hỏi người khác?

| Tình huống | Làm gì |
|---|---|
| Đã tự tìm 30–60 phút, vẫn kẹt | Hỏi, kèm **cái đã thử** và **giả thuyết** |
| Quyết định khó đảo ngược (schema, API công khai, thư viện mới) | Viết đề xuất ngắn, xin review **trước khi code** |
| Ước lượng lệch quá 30% | Báo ngay, kèm phương án cắt phạm vi |

## 4. Câu trả lời mẫu

> "Mình được giao tích hợp ký số hợp đồng điện tử, chưa từng làm. Ngày đầu mình hỏi rõ PM luồng nghiệp vụ và viết 5 tiêu chí chấp nhận gửi lại xác nhận. Mình dành một ngày spike: đọc tài liệu API của nhà cung cấp, viết một test gọi sandbox ký thử được một file PDF. Từ đó mình thấy chỗ khó là callback bất đồng bộ, nên viết đề xuất một trang về bảng trạng thái và xử lý callback trùng để tech lead duyệt. Mình chia thành 4 PR nhỏ, báo tiến độ mỗi ngày ở standup. Tính năng xong sau 8 ngày, so với ước lượng 7 ngày sau spike."

## Câu hỏi nối tiếp

- **Ước lượng thế nào khi chưa biết gì?** Ước lượng riêng phần spike; sau spike mới cam kết con số cho phần còn lại.
- **Bẫy:** "Em sẽ tự tìm hiểu đến khi làm được." Nghe như sẽ biến mất một tuần; người phỏng vấn muốn nghe timebox và lúc bạn lên tiếng.

::::deep[Mẫu đề xuất một trang trước khi code]
1. **Bối cảnh**: vấn đề nghiệp vụ, tiêu chí chấp nhận.
2. **Phương án**: 2–3 cách, mỗi cách một đoạn: ưu, nhược, chi phí.
3. **Khuyến nghị**: chọn cách nào, vì sao, rủi ro còn lại.
4. **Kế hoạch**: các PR nhỏ theo thứ tự, PR nào có thể tách ra làm song song.
5. **Câu hỏi mở**: những gì cần người khác quyết định.

Một trang như vậy mất một hai giờ để viết nhưng tránh được cả tuần làm sai hướng, và để lại tài liệu cho người sau.
::::
