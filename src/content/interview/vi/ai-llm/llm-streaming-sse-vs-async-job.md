---
title: "Khi nào stream câu trả lời LLM qua SSE, khi nào làm job bất đồng bộ?"
level: mid
access: free
order: 210
subtopic: llm-calls
tags: [llm, streaming, sse, async-job]
posts: [goi-llm-tu-backend, rest-api-async-job-va-idempotency-key]
related: [llm-call-timeout-retry-deadline, llm-reduce-latency-p99]
quiz:
  question: "Bạn stream câu trả lời LLM qua SSE. Giữa chừng provider lỗi. Client thấy gì, và cần làm gì?"
  options:
    - "HTTP 500, nên client chỉ cần kiểm status code như thường"
    - "Status đã là 200; cần timeout giữa chunk và kiểm lý do dừng"
    - "Không thấy gì, vì SSE tự retry đoạn bị mất từ provider"
    - "HTTP 504 từ Nginx, vì Nginx luôn đệm hết stream"
  answer: 1
  why: "Header 200 đã gửi trước khi lỗi xảy ra, nên câu bị cắt vẫn là HTTP 200; phải có timeout giữa hai chunk, kiểm lý do dừng và lưu trạng thái bị cắt. Nginx còn phải tắt buffering để stream chạy."
---

## Trả lời ngắn

**Stream qua SSE** khi người dùng **đọc dần văn bản** và cả lời gọi xong **dưới khoảng 30 s**; **job bất đồng bộ** khi tác vụ dài, cần **kết quả trọn vẹn** (JSON) hoặc **chạy hàng loạt**. Output ngắn thì gọi **đồng bộ**.

```mermaid
flowchart TD
  Q["Output ngắn?"] -->|"có"| S["Gọi đồng bộ"]
  Q -->|"không"| R["Người đọc dần,<br/>dưới ~30 s?"]
  R -->|"có"| E["Stream SSE"]
  R -->|"không: JSON, batch"| J["Job async:<br/>202 + poll, webhook"]
```

**3 ý phải nói:**

1. **Stream không giảm tổng thời gian**, chỉ đưa **chữ đầu tới sớm**; retry giữa chừng khó vì đã gửi nửa câu.
2. Bẫy stream: **lỗi tới sau HTTP 200**, cần **timeout giữa hai chunk**, Nginx phải `proxy_buffering off`.
3. **Gom chunk ở server**, lưu lịch sử khi stream kết thúc **hoặc bị cắt**, đánh dấu trạng thái.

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

## Câu hỏi nối tiếp

- **Người dùng tải lại trang giữa lúc stream?** Là một lời gọi mới, trả tiền lần nữa; job async thì không.
- **Stream có giúp cảm nhận không?** Có: chữ đầu tới sớm, người dùng chờ được lâu hơn.
- **Bẫy:** "Stream làm câu trả lời nhanh hơn." Tổng thời gian không đổi; chỉ chữ đầu tới sớm.

::::deep[Vì sao job async chịu được tải lại trang]
Với SSE, kết nối gắn với tab trình duyệt: đóng tab hay mất mạng là mất phần còn lại, và mở lại thường kích hoạt một lời gọi LLM mới. Job async lưu trạng thái ở server với id: client nào hỏi lại cũng nhận cùng kết quả, cùng idempotency key thì không tạo job mới. Có thể kết hợp: job chạy nền và stream tiến độ qua SSE từ backend của mình, kết nối đứt thì client nối lại theo id job.
::::
