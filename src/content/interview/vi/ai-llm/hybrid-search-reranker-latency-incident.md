---
title: "Thêm reranker vào tìm kiếm lai làm p95 của `/search` tăng từ 180 ms lên 1,4 s và 6% request timeout. Bạn xử lý thế nào?"
level: senior
access: pro
order: 240
tags: [rerank, cross-encoder, latency, fallback]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [hybrid-search-and-reciprocal-rank-fusion, hybrid-search-postgres-or-elasticsearch, agent-tool-idempotency-double-refund]
---

## Trả lời ngắn

Trước hết **tắt rerank bằng cờ cấu hình**, quay về **thứ tự RRF** để cứu traffic. Nguyên nhân thường là **rerank quá nhiều ứng viên đồng bộ**: cross-encoder chạy **một lần cho mỗi ứng viên**, 200 ứng viên là chậm và dễ vượt quota (**429**). Sửa gốc: chỉ rerank **30–50** ứng viên, **timeout ~300 ms**, quá hạn thì dùng thứ tự RRF, và **circuit breaker** cho API rerank.

## 1. Vì sao rerank chậm?

| | Bi-encoder (vector search) | Cross-encoder (rerank) |
|---|---|---|
| Cách chạy | Embed câu hỏi và tài liệu riêng, so khoảng cách | Đọc cả cặp (câu hỏi, tài liệu) trong một lần chạy model |
| Chi phí | Rẻ | Tỉ lệ với số ứng viên |
| Độ chính xác | Vừa | Cao hơn |

## 2. Trace cho thấy gì?

- Span `rerank` chiếm **phần lớn thời gian**, tăng theo số ứng viên gửi đi.
- **429** từ nhà cung cấp lúc cao điểm; client **retry** làm chậm thêm.
- **Không có fallback** nên lỗi rerank thành lỗi cả request.

## 3. Thiết kế lại thế nào?

| Việc | Lý do |
|---|---|
| Cửa sổ rerank 30–50 | Phần đầu danh sách RRF đã chứa gần hết tài liệu đúng |
| Timeout 300 ms, fallback về RRF | Rerank là cải thiện, không phải điều kiện bắt buộc |
| Circuit breaker, không retry dồn dập | Tránh khuếch đại khi provider quá tải |
| Đo MRR trước và sau | Chứng minh rerank đáng độ trễ thêm |

MRR chỉ tăng chút ít so với RRF thì **bỏ rerank** ở luồng cần nhanh như autocomplete.

## Tóm tắt

- Cứu trước: tắt rerank bằng flag, dùng thứ tự RRF.
- Cross-encoder tốn tỉ lệ với số ứng viên.
- Rerank 30–50, timeout 300 ms, fallback, circuit breaker.
- Giữ rerank chỉ khi MRR tăng đáng kể.

## Câu hỏi nối tiếp

- **Ngân sách độ trễ theo luồng?** Autocomplete cần dưới ~50 ms, không chỗ cho rerank; RAG chấp nhận thêm vài trăm ms vì top 5 quyết định câu trả lời.
- **Rerank tự host hay dùng API?** Model mở họ bge-reranker chạy nội bộ tránh quota và không gửi dữ liệu ra ngoài, đổi lại phải vận hành GPU/CPU.
- **Bẫy:** "Rerank càng nhiều ứng viên càng tốt." Phần lớn tài liệu đúng đã nằm ở đầu danh sách; thêm ứng viên chủ yếu thêm độ trễ.

::::deep[Rerank trong Spring AI]
Spring AI 2.1 có `DocumentPostProcessor` (ví dụ `DecisionDocumentReranker`) gắn vào `RetrievalAugmentationAdvisor`, chạy sau bước truy xuất và trước khi ghép ngữ cảnh vào prompt. Bọc bước này bằng timeout và circuit breaker (Resilience4j), và khi lỗi thì trả nguyên danh sách theo thứ tự cũ, để rerank không bao giờ làm hỏng cả request.
::::
