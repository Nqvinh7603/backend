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

Trước hết tắt rerank bằng cờ cấu hình và quay về thứ tự RRF để cứu traffic. Nguyên nhân thường là rerank quá nhiều ứng viên một cách đồng bộ: cross-encoder chạy một lần cho mỗi ứng viên, 200 ứng viên là chậm và dễ vượt quota (429). Sửa gốc: chỉ rerank 30-50 ứng viên sau khi ghép, timeout khoảng 300 ms, quá hạn thì dùng thứ tự RRF, và circuit breaker cho API rerank.

## Giải thích sâu

### Vì sao rerank chậm

Vector search dùng bi-encoder: câu hỏi và tài liệu được embed riêng, so bằng khoảng cách, rẻ. Cross-encoder đọc cả cặp (câu hỏi, tài liệu) trong một lần chạy model nên chính xác hơn, nhưng thời gian tỉ lệ với số ứng viên.

### Đọc trace

- Span `rerank` chiếm phần lớn thời gian và tăng theo số ứng viên gửi đi.
- 429 từ nhà cung cấp lúc cao điểm, client retry làm chậm thêm.
- Không có fallback nên lỗi rerank thành lỗi cả request.

### Thiết kế lại

| Việc | Lý do |
| --- | --- |
| Cửa sổ rerank 30-50 | phần đầu danh sách RRF đã chứa gần hết tài liệu đúng |
| Timeout 300 ms, fallback về RRF | rerank là cải thiện, không phải điều kiện bắt buộc |
| Circuit breaker, không retry dồn dập | tránh khuếch đại khi provider quá tải |
| Đo MRR trước và sau | chứng minh rerank đáng độ trễ thêm |

Nếu MRR chỉ tăng chút ít so với RRF trên tập đo, bỏ rerank ở các luồng cần nhanh như autocomplete.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói số: autocomplete cần dưới khoảng 50 ms, không chỗ cho rerank; RAG chấp nhận thêm vài trăm ms vì top 5 quyết định câu trả lời.
- Nối tiếp: "Rerank tự host hay dùng API?" → model mở họ bge-reranker chạy nội bộ tránh quota và gửi dữ liệu ra ngoài, đổi lại phải vận hành GPU/CPU.
- Spring AI 2.1 có `DocumentPostProcessor` (ví dụ `DecisionDocumentReranker`) gắn vào `RetrievalAugmentationAdvisor`.
