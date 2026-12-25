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

Cho thiết kế **"chạy trên giấy"** bằng số, **tự nêu điểm yếu** trước khi bị hỏi, nói trade-off theo mẫu **"chọn X vì Y, chấp nhận Z"**.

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
3. Bị phản biện: hỏi ràng buộc, chỉ đường thoát.

## 1. Kiểm chứng thiết kế trước khi code bằng gì?

Giống kiến trúc sư thuyết minh bản vẽ: chưa xây nhưng phải chỉ được tải trọng, lối thoát hiểm, chỗ yếu.

- **Truy vết yêu cầu**: mỗi NFR có cơ chế đáp ứng (p99 < 100 ms → cache).
- **Kiểm số**: QPS, dung lượng, connection có khớp tài nguyên.
- **Đi qua lỗi**: Redis chết, Kafka lag 10 phút, region mất mạng thì sao.

## 2. Câu trade-off thuyết phục nghe thế nào?

> "Mình chọn cache vì đọc gấp 100 lần ghi và cần p99 < 100 ms. Đổi lại dữ liệu có thể cũ vài giây; nếu nghiệp vụ không chấp nhận thì đọc thẳng DB cho luồng đó."

Giấu điểm yếu rồi bị hỏi trúng thì mất điểm hơn nhiều.

## 3. Trình bày cho người không chuyên?

**Kết luận trước**, lý do có số, cuối cùng **chi phí và rủi ro**: "Đề xuất dùng hàng đợi gửi email; đặt hàng giảm từ 1,2 s xuống 300 ms; tốn 3 ngày công."

## Câu hỏi nối tiếp

- **Tín hiệu senior rõ nhất?** Tự nói điểm yếu trước khi bị hỏi.
- **Giả định sai giữa chừng?** Chỉ đường thoát đã chuẩn bị, không đập đi làm lại.
- **Bẫy:** "Sơ đồ càng nhiều hộp càng ấn tượng." Thiết kế đơn giản nhất đạt NFR mới là tốt.
