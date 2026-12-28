---
title: "Hoá đơn LLM tăng từ 1.200 USD lên 9.800 USD trong một tháng và không ai chỉ ra được endpoint nào. Bạn điều tra và phòng lần sau thế nào?"
level: senior
access: pro
order: 330
subtopic: cost-observability
tags: [llm, cost, observability, incident]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-prompt-content-logging-pii, prompt-regression-ci-gate-and-model-alias]
quiz:
  question: "Hoá đơn LLM tăng 8 lần trong một tháng, tổng token theo endpoint không cho thấy phần nào gây tăng. Bước điều tra tiếp theo?"
  options:
    - "Đổi ngay sang model rẻ nhất cho mọi tính năng để cắt chi phí"
    - "Tách token theo feature, model, prompt version, xem phân phối mỗi request"
    - "Mở ticket với provider vì chắc chắn họ đã tính tiền sai tháng này"
    - "Tắt prompt caching vì cache làm tăng số token tính tiền"
  answer: 1
  why: "Số tổng không cho biết phần nào tăng. Xem phân phối token vào của mỗi request theo feature và prompt version mới thấy request gửi kèm toàn bộ lịch sử chat, RAG lấy quá nhiều đoạn hay agent gọi lặp tool. Đổi model không sửa được nguyên nhân."
  wrong:
    - "Giá mỗi token giảm nhưng lượng token thừa vẫn còn và chưa ai biết nó đến từ đâu; chất lượng có thể giảm."
    - "Hoá đơn tính từ token bạn gửi. Chưa xem `usage` của chính mình thì chưa có cơ sở nói provider tính sai."
    - "Token đọc từ cache được tính rẻ hơn token vào thường, nên tắt cache chỉ làm hoá đơn tăng thêm."
---

## Trả lời ngắn

Chia token theo tính năng, model và phiên bản prompt, rồi xem phân phối token vào của từng request. Hay gặp nhất là ngữ cảnh phình ra hoặc agent lặp tool.

```mermaid
flowchart TD
  A["Token theo feature × model"] --> B["p50/p95 token vào<br/>mỗi request"]
  B --> C["Số lượt tool<br/>mỗi request"]
  C --> D["So theo prompt_version"]
  D --> E["Tỉ lệ cache đọc"]
```

**3 ý phải nói:**

1. Con số tổng che mất chỗ phình.
2. Đo riêng token vào và token ra.
3. Cảnh báo theo ngân sách ngày.

## 1. Xem p50, p95 thay vì trung bình

Một tính năng có 1.000 request: 900 cái dùng 2.000 token vào, 100 cái dùng 60.000. Trung bình ra 7.800, chưa có gì lạ. Nhưng p50 là 2.000 còn p95 là 60.000: một phần mười số request đang ngốn 77% token.

Nên trước hết chia theo `feature` và `prompt_version`, xem đường nào dốc lên từ bản deploy nào. Sau đó xem p50, p95 của nhóm đó, rồi mở vài request ở mức p95 trở lên ra đọc.

## 2. Ba nguyên nhân làm token vào tăng

| Nguyên nhân | Dấu hiệu |
|---|---|
| Gửi nguyên lịch sử chat | token vào tăng dần theo độ dài session |
| RAG lấy quá nhiều đoạn | token vào nhảy vọt sau khi đổi top-k |
| Agent lặp tool | số vòng tool mỗi request tăng |

Agent lặp tool tốn rất nhanh, vì vòng sau gửi lại cả các vòng trước. Mỗi vòng thêm 2.000 token thì 5 vòng gửi tổng cộng 30.000, còn 10 vòng là 110.000.

## 3. Cảnh báo ngân sách, giới hạn vòng tool

Đặt cảnh báo khi chi phí ngày vượt ngân sách. Chặn số vòng tool và độ dài lịch sử gửi đi. Prompt nên đổi được bằng cấu hình, để quay lui mà không phải deploy.

## Câu hỏi nối tiếp

- **Đặt chỗ đo ở đâu?** Bọc ngoài cả vòng lặp tool, để không sót lời gọi nào.
- **Có khi nào do cache không?** Có. Tỉ lệ đọc cache tụt sau một bản deploy thì cùng số token mà tiền vẫn tăng.
- **Bẫy:** Đổi hết sang model rẻ khi chưa tìm ra nguyên nhân. Đơn giá giảm, ngữ cảnh vẫn phình, và giờ còn phải lo chất lượng.
