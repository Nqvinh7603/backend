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
  wrong:
    - "Streaming chỉ đưa chữ đầu tiên tới sớm hơn; 400 token vẫn sinh mất chừng ấy thời gian."
    - "Lần gọi lại phải sinh 400 token từ đầu, nên chỉ cộng thêm thời gian và tải."
    - "Token được sinh ở phía provider. Thread của server bạn chỉ ngồi chờ, thêm bao nhiêu cũng không nhanh hơn."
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

1. Streaming chỉ đưa chữ đầu tới sớm.
2. p99 hay do vài output rất dài.
3. Tác vụ trên 30 giây thì làm async.

## 1. Có những đòn bẩy nào?

Giống đọc chính tả: người đọc nói từng chữ, bài càng dài càng lâu; muốn nhanh thì bài phải ngắn. 1.000 token ở 50 token/giây là 20 giây.

| Đòn bẩy | Giảm gì |
|---|---|
| Yêu cầu trả lời ngắn, giới hạn token | thời gian sinh |
| Cache prompt, bớt token vào | thời gian tới token đầu |
| Streaming | cảm giác chờ, không giảm tổng |
| Model nhỏ hơn | mỗi token nhanh hơn, phải đo chất lượng |

## 2. Đo cho đúng thế nào?

- Tách thời gian tới token đầu và thời gian sinh.
- Xem p99 theo số token ra và số vòng gọi tool.

## 3. Tác vụ vẫn quá lâu?

Chuyển sang job bất đồng bộ: trả mã job ngay, client hỏi lại hoặc nhận thông báo khi xong.

## Câu hỏi nối tiếp

- **Vòng gọi tool ảnh hưởng gì?** Mỗi vòng cộng thêm một lần tới token đầu và thời gian sinh.
- **Song song hoá được không?** Các lời gọi độc lập thì chạy song song, các bước phụ thuộc nhau thì không.
- **Bẫy:** "Bật streaming là giảm p99." Tổng thời gian không đổi, chỉ chữ đầu tới sớm hơn.
