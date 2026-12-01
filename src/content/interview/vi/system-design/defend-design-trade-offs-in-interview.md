---
title: "Làm sao thuyết phục người phỏng vấn (hoặc stakeholder) rằng thiết kế của bạn tốt khi chưa có dòng code nào?"
level: senior
access: pro
order: 150
subtopic: approach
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
---

## Trả lời ngắn

Cho thiết kế **"chạy trên giấy"** bằng số ước lượng và luồng đọc/ghi, **tự nêu điểm yếu** trước khi bị hỏi, rồi nói trade-off theo mẫu **"chọn X vì Y, chấp nhận Z, nếu W đổi thì chuyển sang V"**.

```mermaid
flowchart TD
  A["Chạy thiết kế trên giấy"] -->|"yêu cầu, NFR, số"| B["Mô phỏng luồng đọc/ghi"]
  B --> C["Tự nêu điểm yếu,<br/>failure mode"]
  C --> D["Chọn X vì Y,<br/>chấp nhận Z"]
  D --> E["Nếu W đổi,<br/>chuyển sang V"]
```

**3 ý phải nói:**

1. Đi qua từng yêu cầu và NFR **có số**, mô phỏng luồng đọc/ghi, các **failure mode** và kịch bản biên.
2. **Tự nêu điểm yếu** trước khi bị hỏi; bị phản biện thì hỏi thêm ràng buộc, chỉ ra **đường thoát** đã chuẩn bị.
3. Với người không chuyên: **kết luận trước**, lý do có số, cuối cùng **chi phí và rủi ro**.

## 1. Kiểm chứng thiết kế trước khi code bằng gì?

- **Truy vết yêu cầu**: mỗi yêu cầu chức năng có endpoint và luồng dữ liệu; mỗi NFR có cơ chế đáp ứng (p99 < 100 ms → cache + đọc một round-trip).
- **Kiểm tra số**: QPS, storage, số connection theo Little's Law có khớp tài nguyên không.
- **Đi qua lỗi**: "node cache chết", "Kafka lag 10 phút", "region mất mạng": hệ thống làm gì, mất gì.
- **Kịch bản biên**: hai request đồng thời, request gửi lại, dữ liệu nóng (celebrity, flash sale).
- **Prototype/spike** cho phần rủi ro nhất; **ADR** ghi lại phương án đã loại.

## 2. Câu trade-off thuyết phục nghe thế nào?

> "Mình chọn fan-out on write cho user thường vì đọc feed nhiều gấp 100 lần ghi và cần p99 < 100 ms. Đổi lại tốn bộ nhớ inbox và ghi chậm với tài khoản lớn, nên tài khoản > 10K follower chuyển sang pull."

## 3. Trình bày cho stakeholder không chuyên?

Theo **pyramid principle** (kết luận trước, chi tiết sau):

> "Đề xuất dùng hàng đợi cho gửi email. Lý do: thời gian đặt hàng giảm từ 1,2 s xuống 300 ms, không mất email khi nhà cung cấp lỗi. Chi phí: 3 ngày công, thêm một thành phần phải giám sát."

## 4. Bị phản biện thì làm gì?

- **Đừng bảo vệ bằng mọi giá**: hỏi thêm ràng buộc.
- Hợp lý thì **điều chỉnh và nói vì sao**.
- Luôn có **đường thoát** nếu giả định sai, ví dụ khoá shard có thể migrate dần.

## Câu hỏi nối tiếp

- **Tín hiệu senior rõ nhất là gì?** Tự nói ra điểm yếu trước khi bị hỏi.
- **Giả định sai giữa chừng?** Chỉ ra đường thoát đã chuẩn bị, không đập đi làm lại.
- **Bẫy:** "Sơ đồ càng nhiều hộp càng ấn tượng." Thiết kế đơn giản nhất đáp ứng được NFR mới là thiết kế tốt.

::::deep[Một lượt "failure walk-through" mẫu]
Lấy từng thành phần trên sơ đồ, hỏi ba câu: **chết hẳn** thì sao, **chậm 10 lần** thì sao, **trả dữ liệu sai/cũ** thì sao. Ví dụ Redis chết: đọc dội thẳng DB → cần request coalescing và giới hạn tải. Kafka lag: thông báo trễ nhưng đơn vẫn tạo được → chấp nhận, alert theo lag. Region mất mạng: DNS failover, RPO bao nhiêu giây dữ liệu. Câu trả lời cho mỗi ô là một dòng trong bảng rủi ro.
::::
