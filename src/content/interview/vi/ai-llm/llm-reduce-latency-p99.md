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

Thời gian chờ gồm lúc đợi token đầu, cộng số token ra × thời gian mỗi token. Token ra sinh lần lượt, nên cách rõ nhất là viết ngắn lại.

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

## 1. Thời gian sinh tăng theo token ra

Giả sử model sinh 50 token mỗi giây và câu trả lời dài 400 token. Riêng phần viết đã mất 400 / 50 = 8 giây, còn 1 giây là chờ token đầu. Rút xuống 150 token thì phần viết còn 3 giây, tổng 4 giây.

Ghi trong prompt "tối đa 5 câu", hoặc trả JSON theo schema gọn. Giới hạn token chỉ nên làm chốt chặn, vì chạm nó thì câu bị cắt ngang.

## 2. Phân tích p99 theo số token ra

Ghi riêng thời gian tới token đầu và thời gian sinh, rồi xếp các request chậm theo số token ra và số vòng gọi tool. Chậm nhất thường là vài câu trả lời rất dài, hoặc agent chạy nhiều vòng và vòng nào cũng phải chờ token đầu.

Nếu token đầu mới là chỗ chậm thì cache prompt và bớt token vào. Model nhỏ hơn thường cũng sinh nhanh hơn, nhưng phải đo chất lượng.

## 3. Stream hoặc job bất đồng bộ

Cần đọc cả đoạn dài thì stream, người dùng thấy chữ sau 1 giây thay vì 9, dù tổng vẫn vậy. Việc nào vẫn trên 30 giây thì trả mã job ngay, làm ở nền, xong thì báo.

## Câu hỏi nối tiếp

- **Chạy song song được không?** Các lời gọi độc lập thì được. Bước sau cần kết quả bước trước thì vẫn phải chờ.
- **Thêm retry cho request chậm?** Lần gọi mới phải sinh lại từ token đầu tiên, nên thường còn lâu hơn.
- **Bẫy:** Bật streaming rồi báo p99 đã giảm. Đo tới token cuối thì vẫn 9 giây, chỉ có chữ đầu tới sớm hơn.
