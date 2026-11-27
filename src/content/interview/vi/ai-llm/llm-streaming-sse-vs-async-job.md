---
title: "Khi nào stream câu trả lời LLM qua SSE, khi nào làm job bất đồng bộ?"
level: mid
access: free
order: 20
tags: [llm, streaming, sse, async-job]
posts: [goi-llm-tu-backend, rest-api-async-job-va-idempotency-key]
related: [llm-call-timeout-retry-deadline, llm-reduce-latency-p99]
---

## Trả lời ngắn

Stream qua Server-Sent Events khi người dùng đọc dần văn bản và cả lời gọi xong trong khoảng dưới 30 s (chat). Làm job bất đồng bộ (trả `202` kèm id, client poll hoặc nhận webhook) khi tác vụ dài hơn, khi cần kết quả trọn vẹn rồi mới dùng (JSON), hoặc khi xử lý hàng loạt. Gọi đồng bộ không stream chỉ hợp output ngắn.

## Giải thích sâu

| | Đồng bộ | Stream SSE | Job bất đồng bộ |
| --- | --- | --- | --- |
| Hợp với | phân loại, trích xuất ngắn | chat, văn bản dài cho người đọc | tài liệu dài, batch, > 30 s |
| Thời gian tới chữ đầu | bằng tổng thời gian | sớm | không áp dụng |
| Retry khi lỗi | dễ | khó: đã gửi nửa câu | dễ, kèm idempotency key |
| Vướng proxy | timeout đọc | timeout đọc, buffer | không |

- Stream không giảm tổng thời gian, chỉ giảm thời gian tới chữ đầu tiên.
- Lỗi có thể tới sau HTTP 200 dưới dạng sự kiện lỗi trong stream; cần timeout giữa hai chunk (Reactor `timeout(Duration)`) và thông báo gián đoạn.
- Nginx mặc định `proxy_read_timeout 60s` và buffer phản hồi; SSE cần `proxy_buffering off`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Stream rồi thì làm sao lưu lịch sử?" → gom chunk ở server, ghi khi stream kết thúc hoặc bị cắt, đánh dấu trạng thái.
- Ý ghi điểm: nói được người dùng tải lại trang giữa lúc stream là một lời gọi mới, trả tiền lần nữa; job thì không.
