---
title: "Khi nào stream câu trả lời LLM qua SSE, khi nào làm job bất đồng bộ?"
level: mid
access: free
order: 110
subtopic: llm-calls
tags: [llm, streaming, sse, async-job]
posts: [goi-llm-tu-backend, rest-api-async-job-va-idempotency-key]
related: [llm-call-timeout-retry-deadline, llm-reduce-latency-p99]
---

## Trả lời ngắn

**Stream qua Server-Sent Events** khi người dùng **đọc dần văn bản** và cả lời gọi xong **dưới khoảng 30 s** (chat). **Job bất đồng bộ** (trả `202` kèm id, client poll hoặc nhận webhook) khi tác vụ **dài hơn**, khi cần **kết quả trọn vẹn** rồi mới dùng (JSON), hoặc **xử lý hàng loạt**. Gọi **đồng bộ không stream** chỉ hợp output ngắn.

## 1. Ba cách so với nhau thế nào?

| | Đồng bộ | Stream SSE | Job bất đồng bộ |
|---|---|---|---|
| Hợp với | Phân loại, trích xuất ngắn | Chat, văn bản dài cho người đọc | Tài liệu dài, batch, > 30 s |
| Thời gian tới chữ đầu | Bằng tổng thời gian | Sớm | Không áp dụng |
| Retry khi lỗi | Dễ | Khó: đã gửi nửa câu | Dễ, kèm idempotency key |
| Vướng proxy | Timeout đọc | Timeout đọc, buffer | Không |

**Stream không giảm tổng thời gian**, chỉ giảm thời gian tới chữ đầu.

## 2. Stream có những bẫy gì?

- **Lỗi có thể tới sau HTTP 200**, dưới dạng sự kiện lỗi trong stream.
- Cần **timeout giữa hai chunk** (Reactor `timeout(Duration)`) và thông báo gián đoạn cho người dùng.
- Nginx mặc định `proxy_read_timeout 60s` và **buffer phản hồi**: SSE cần `proxy_buffering off`.

## 3. Lưu lịch sử khi stream thế nào?

- **Gom chunk ở server**.
- Ghi khi stream **kết thúc hoặc bị cắt**, đánh dấu trạng thái (hoàn chỉnh / bị gián đoạn).

## Tóm tắt

- Chat dưới 30 s: SSE.
- Dài, cần JSON trọn vẹn, batch: job async (202 + poll/webhook).
- Ngắn: đồng bộ.
- Stream: lỗi sau 200, timeout giữa chunk, tắt buffering ở proxy.

## Câu hỏi nối tiếp

- **Người dùng tải lại trang giữa lúc stream?** Là một lời gọi mới, trả tiền lần nữa; job async thì không.
- **Stream có giúp cảm nhận không?** Có: chữ đầu tới sớm, người dùng chờ được lâu hơn.
- **Bẫy:** "Stream làm câu trả lời nhanh hơn." Tổng thời gian không đổi; chỉ chữ đầu tới sớm.

::::deep[Vì sao job async chịu được tải lại trang]
Với SSE, kết nối gắn với tab trình duyệt: đóng tab hay mất mạng là mất phần còn lại, và mở lại thường kích hoạt một lời gọi LLM mới. Job async lưu trạng thái ở server với id: client nào hỏi lại cũng nhận cùng kết quả, cùng idempotency key thì không tạo job mới. Có thể kết hợp: job chạy nền và stream tiến độ qua SSE từ backend của mình, kết nối đứt thì client nối lại theo id job.
::::
