---
title: "Tính năng LLM có p99 là 9 giây: giảm độ trễ bằng cách nào?"
level: senior
access: pro
order: 230
subtopic: llm-calls
tags: [llm, latency, streaming, prompt-caching]
posts: [chi-phi-va-do-tre-llm-api, goi-llm-tu-backend, tim-kiem-lai-full-text-vector-rerank]
related: [llm-streaming-sse-vs-async-job, prompt-caching-prefix-cache-miss, hybrid-search-and-reciprocal-rank-fusion, hybrid-search-postgres-or-elasticsearch]
quiz:
  question: "Tính năng LLM có p99 9 giây; phần lớn thời gian là sinh khoảng 400 token ra. Đòn bẩy rõ nhất?"
  options:
    - "Giảm số token ra: yêu cầu ngắn hơn, giới hạn token, schema gọn"
    - "Bật streaming để giảm tổng thời gian sinh câu trả lời"
    - "Thêm retry để request chậm được gọi lại cho nhanh hơn"
    - "Tăng số thread của server để model sinh token nhanh hơn"
  answer: 0
  why: "Token ra sinh tuần tự, nên độ trễ tăng theo số token ra. Streaming chỉ đưa chữ đầu tới sớm, tổng thời gian không đổi."
---

## Trả lời ngắn

**Độ trễ ≈ thời gian tới token đầu + số token ra × thời gian mỗi token.** Token ra **sinh tuần tự**, nên **giảm token ra** là đòn bẩy rõ nhất.

```mermaid
flowchart TD
  A["p99 cao"] --> B["Tách token đầu<br/>và thời gian sinh"]
  B -->|"sinh lâu"| C["Giảm token ra, stream"]
  B -->|"token đầu lâu"| D["Cache prompt,<br/>bớt token vào"]
  C --> E["Vẫn trên 30 s?"]
  E -->|"có"| F["Chuyển job async"]
```

**3 ý phải nói:**

1. **Giảm token ra** (yêu cầu ngắn, giới hạn token, schema gọn): 1.000 token ở 50 token/s là **20 s**.
2. **Stream** cho chữ đầu tới sớm (tổng không đổi), **cache prompt** và **bớt token vào**; **model nhỏ hơn** chỉ khi đo chất lượng vẫn đạt.
3. p99 thường do **vài output rất dài** và **vòng gọi tool cộng dồn**; tác vụ **trên 30 s** thì làm **async**.

## 1. Có những đòn bẩy nào?

| Đòn bẩy | Tác động | Cái giá |
|---|---|---|
| Ít token ra | Gần tuyến tính: 1.000 token ở 50 token/s là 20 s | Có thể thiếu ý |
| Stream | Chữ đầu sớm, tổng không đổi | Khó retry giữa chừng |
| Cache prompt | Giảm thời gian tới token đầu với prefix dài | Phải giữ prefix ổn định |
| Ít token vào | Ít đoạn RAG, tóm tắt lịch sử | Mất ngữ cảnh |
| Model nhỏ hơn | Nhanh hơn mỗi token | Phải đo chất lượng |
| Song song hoá | Chia tài liệu, gọi song song | Tốn rate limit |

## 2. Đo cho đúng thế nào?

- Tách **thời gian tới token đầu** và **thời gian sinh**.
- p99 thường do **vài request có output rất dài**.
- **Vòng gọi tool cộng dồn**: mỗi vòng là một lần gọi model nữa; giảm số vòng hoặc **gọi tool song song**.

## 3. Tác vụ vẫn quá lâu?

- Tác vụ **trên 30 s**: đừng ép xuống, chuyển thành **job bất đồng bộ** (202 + poll hoặc webhook).

## Câu hỏi nối tiếp

- **Đổi model nhỏ, kiểm chất lượng thế nào?** Tập vàng chạy trên cả hai model, so điểm trước khi đổi.
- **Độ trễ cảm nhận khác tổng thời gian thế nào?** Người dùng thấy chữ đầu sau 500 ms thì chờ được 10 s; stream cải thiện cảm nhận, không cải thiện tổng.
- **Thêm reranker làm p95 của `/search` tăng vọt thì sao?** Tắt rerank bằng cờ, quay về thứ tự RRF; sửa gốc: chỉ rerank 30–50 ứng viên, timeout ~300 ms rồi fallback, circuit breaker cho API rerank.
- **Bẫy:** "Prompt ngắn hơn là nhanh hơn nhiều." Token vào ảnh hưởng thời gian tới token đầu; tổng thời gian chủ yếu do token ra.

::::deep[Vì sao token ra là nút thắt]
Model xử lý toàn bộ token vào **song song** trong một lượt (prefill), nhưng sinh token ra **từng cái một** (decode), mỗi token phụ thuộc token trước. 2.000 token vào có thể prefill trong vài trăm ms, còn 1.000 token ra ở 50 token/s mất 20 giây. Vì vậy yêu cầu output gọn (JSON schema chặt, "trả lời tối đa 3 câu", `max_tokens`) thường giảm độ trễ nhiều hơn mọi tối ưu khác.
::::

::::deep[Reranker làm chậm tìm kiếm lai]
Cross-encoder đọc cả cặp (câu hỏi, tài liệu) trong một lần chạy model, nên chi phí **tỉ lệ với số ứng viên**; 200 ứng viên là chậm và dễ vượt quota (429), client retry làm chậm thêm, không có fallback thì lỗi rerank thành lỗi cả request.

| Việc | Lý do |
|---|---|
| Cửa sổ rerank 30–50 | Phần đầu danh sách RRF đã chứa gần hết tài liệu đúng |
| Timeout 300 ms, fallback về RRF | Rerank là cải thiện, không phải điều kiện bắt buộc |
| Circuit breaker, không retry dồn dập | Tránh khuếch đại khi provider quá tải |
| Đo MRR trước và sau | Chứng minh rerank đáng độ trễ thêm |

Autocomplete cần dưới ~50 ms, không chỗ cho rerank; RAG chấp nhận thêm vài trăm ms. Model mở họ bge-reranker tự host tránh quota, đổi lại phải vận hành GPU/CPU.
::::
