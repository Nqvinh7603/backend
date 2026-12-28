---
status: hidden
title: "Làm sao thuyết phục người phỏng vấn (hoặc stakeholder) rằng thiết kế của bạn tốt khi chưa có dòng code nào?"
level: senior
access: pro
order: 150
subtopic: approach
tier: extended
tags: [interview-process, trade-off, communication]
posts: [phan-tich-trade-off-nhu-senior, phong-van-system-design-quy-trinh-va-yeu-cau, giai-quyet-van-de-va-trade-off]
related: [trade-off-analysis-like-senior, system-design-interview-first-10-minutes, estimation-to-design-decisions]
quiz:
  question: "Bạn biết thiết kế cache của mình sẽ trả dữ liệu cũ vài giây. Cách trình bày thuyết phục nhất với người phỏng vấn?"
  options:
    - "Không nhắc tới, chỉ trả lời nếu người phỏng vấn hỏi"
    - "Khẳng định thiết kế không có điểm yếu nào đáng kể"
    - "Tự nêu trước: chọn vì latency, chấp nhận dữ liệu cũ"
    - "Thay cache bằng một công nghệ mới hơn để tránh bị hỏi"
  answer: 2
  why: "Tự nêu điểm yếu theo mẫu chọn X vì Y, chấp nhận Z, đổi sang V khi W cho thấy bạn đã cân nhắc. Giấu đi rồi bị hỏi trúng thì trông như chưa nghĩ tới."
  wrong:
    - "Bị hỏi trúng rồi mới nói thì trông như chưa nghĩ tới, mất điểm hơn nhiều so với tự nêu."
    - "Thiết kế nào cũng có trade-off. Nói không có điểm yếu là dấu hiệu chưa phân tích kỹ."
    - "Công nghệ mới vẫn có trade-off riêng, và bạn sẽ bị hỏi vì sao đổi. Né câu hỏi không thuyết phục được ai."
---

## Trả lời ngắn

Chạy thử thiết kế trên giấy, tự nêu điểm yếu trước khi bị hỏi, rồi nói trade-off theo mẫu "chọn X vì Y, chấp nhận Z".

```mermaid
flowchart TD
  A["Chạy thiết kế trên giấy"] -->|"yêu cầu, NFR, số"| B["Mô phỏng luồng đọc/ghi"]
  B --> C["Tự nêu điểm yếu,<br/>failure mode"]
  C --> D["Chọn X vì Y,<br/>chấp nhận Z"]
  D --> E["Nếu W đổi,<br/>chuyển sang V"]
```

**3 ý phải nói:**

1. Chạy thử thiết kế bằng số và lỗi.
2. Tự nêu điểm yếu trước.
3. Bị phản biện: hỏi ràng buộc, nêu phương án khác.

## 1. Kiểm thiết kế bằng NFR, con số và tình huống lỗi

Sơ đồ trên bảng có API, Redis và PostgreSQL, còn yêu cầu ghi p99 < 100 ms. Chỉ vào Redis và nói nó ở đó để đạt con số này. Làm tương tự với từng NFR; NFR nào chưa có thành phần đáp ứng thì thiết kế còn thiếu.

Tiếp theo so QPS, dung lượng, connection với sức từng thành phần. Cuối cùng nói người dùng thấy gì khi Redis chết, Kafka lag 10 phút hoặc một region mất mạng.

## 2. Câu trade-off nêu đủ lý do, cái giá và phương án thay thế

> "Mình chọn cache vì đọc gấp 100 lần ghi và cần p99 < 100 ms. Đổi lại dữ liệu có thể cũ vài giây; nếu nghiệp vụ không chấp nhận thì đọc thẳng DB cho luồng đó."

Nếu giấu chuyện dữ liệu cũ rồi bị hỏi trúng, bạn trông như chưa nghĩ tới nó.

## 3. Với stakeholder, nói kết luận trước chi tiết

Người không chuyên cần biết đề xuất là gì, được gì và tốn gì. Ví dụ: "Đề xuất dùng hàng đợi gửi email. Đặt hàng giảm từ 1,2 s xuống 300 ms. Tốn 3 ngày công, và email có thể tới chậm hơn."

## Câu hỏi nối tiếp

- **Người phỏng vấn phản đối thì sao?** Hỏi họ đang nghĩ tới ràng buộc nào, rồi xét lại theo đó.
- **Giả định sai giữa chừng?** Chuyển sang phương án thay thế đã nêu, chỉ sửa phần bị ảnh hưởng.
- **Bẫy:** Vẽ thêm Kafka hay microservice cho ấn tượng thì bạn phải giải thích vì sao cần chúng. Chọn thiết kế đơn giản nhất đạt đủ NFR.
