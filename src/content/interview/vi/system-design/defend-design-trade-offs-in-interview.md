---
title: "Làm sao thuyết phục người phỏng vấn (hoặc stakeholder) rằng thiết kế của bạn tốt khi chưa có dòng code nào?"
level: senior
access: pro
order: 150
tags: [interview-process, trade-off, communication]
posts: [phan-tich-trade-off-nhu-senior, phong-van-system-design-quy-trinh-va-yeu-cau, giai-quyet-van-de-va-trade-off]
related: [trade-off-analysis-like-senior, system-design-interview-first-10-minutes, estimation-to-design-decisions]
---

## Trả lời ngắn

Chứng minh bằng cách cho thiết kế "chạy trên giấy": đi qua từng yêu cầu và NFR với số liệu ước lượng, mô phỏng luồng đọc/ghi, rồi chủ động nêu điểm yếu và failure mode cùng cách xử lý. Khi nói về trade-off, dùng mẫu "chọn X vì yêu cầu Y, đổi lại chấp nhận Z, nếu W thay đổi thì chuyển sang V". Với người không chuyên, trình bày top-down: kết luận trước, lý do có số, cuối cùng là chi phí và rủi ro.

## Giải thích sâu

Các cách kiểm chứng thiết kế trước khi code:

- **Truy vết yêu cầu**: mỗi functional requirement có endpoint và luồng dữ liệu; mỗi NFR có cơ chế đáp ứng (p99 < 100 ms → cache + đọc một round-trip).
- **Kiểm tra số**: QPS, storage, số connection theo Little's Law có khớp với tài nguyên không.
- **Failure walk-through**: "node cache chết", "Kafka lag 10 phút", "region mất mạng": hệ thống làm gì, mất gì.
- **Kịch bản biên**: hai request đồng thời, request gửi lại, dữ liệu nóng (celebrity, flash sale).
- **Prototype/spike** cho phần rủi ro nhất, và ADR ghi lại các phương án đã loại.

Mẫu câu trade-off thuyết phục:

> "Mình chọn fan-out on write cho user thường vì đọc feed nhiều gấp 100 lần ghi và cần p99 < 100 ms. Đổi lại tốn bộ nhớ inbox và ghi chậm với tài khoản lớn, nên tài khoản > 10K follower chuyển sang pull."

Với stakeholder không chuyên (pyramid principle): "Đề xuất dùng hàng đợi cho gửi email. Lý do: giảm thời gian đặt hàng từ 1,2 s xuống 300 ms, không mất email khi nhà cung cấp lỗi. Chi phí: 3 ngày công, thêm một thành phần phải giám sát."

## Mẹo trả lời / Câu hỏi nối tiếp

- Tự nói ra điểm yếu trước khi bị hỏi; đó là tín hiệu Senior rõ nhất.
- Khi bị phản biện, đừng bảo vệ bằng mọi giá: hỏi thêm ràng buộc, nếu hợp lý thì điều chỉnh và nói vì sao.
- Luôn có "đường thoát": cách đổi hướng nếu giả định sai (ví dụ khoá shard có thể migrate dần).
- **Hiểu lầm thường gặp:** sơ đồ càng nhiều hộp càng ấn tượng. Thiết kế đơn giản nhất đáp ứng được NFR mới là thiết kế tốt.
