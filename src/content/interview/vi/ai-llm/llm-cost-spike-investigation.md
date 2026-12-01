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
  question: "Hoá đơn LLM tăng 8 lần trong một tháng, tổng token theo endpoint không chỉ ra thủ phạm. Bước điều tra tiếp theo?"
  options:
    - "Đổi ngay sang model rẻ nhất cho mọi tính năng để cắt chi phí"
    - "Tách token theo feature, model, prompt version, xem phân phối mỗi request"
    - "Mở ticket với provider vì chắc chắn họ đã tính tiền sai tháng này"
    - "Tắt prompt caching vì cache làm tăng số token tính tiền"
  answer: 1
  why: "Tổng che mất chỗ phình; xem phân phối token vào mỗi request theo feature và prompt version mới lộ ra lịch sử nhét nguyên, RAG lấy quá nhiều đoạn hay agent lặp tool. Đổi model mù quáng không sửa nguyên nhân."
---

## Trả lời ngắn

Tách token theo **feature, model, phiên bản prompt**, rồi xem **phân phối token vào mỗi request**, không chỉ tổng. Thủ phạm hay gặp là **ngữ cảnh phình** và **agent lặp tool**.

```mermaid
flowchart TD
  A["Token theo feature × model"] --> B["p50/p95 token vào<br/>mỗi request"]
  B --> C["Số lượt tool<br/>mỗi request"]
  C --> D["So theo prompt_version"]
  D --> E["Tỉ lệ cache đọc"]
```

**3 ý phải nói:**

1. Nguyên nhân thường là **lịch sử nhét nguyên**, **RAG lấy quá nhiều đoạn**, **agent lặp tool** (token tăng gần như bình phương theo số lượt).
2. Đo **token vào và ra riêng** bằng advisor **bọc ngoài** vòng tool, gắn nhãn `feature` và `prompt_version`.
3. Phòng lần sau: **cảnh báo theo ngân sách ngày**, prompt **quay lui bằng cấu hình**, giới hạn lượt tool và độ dài lịch sử.

## 1. Điều tra theo thứ tự nào?

1. **Token vào/ra theo feature × model**, quy ra tiền: thấy ngay feature nào tăng.
2. **p50/p95 token vào mỗi request** của feature đó: tăng vì nhiều request hơn hay vì mỗi request to hơn?
3. **Số lượt chat mỗi request**: agent lặp tool làm token tăng **gần như bình phương** theo số lượt.
4. **So theo `prompt_version`**: thời điểm tăng có trùng một lần đổi prompt không?
5. **Tỉ lệ cache đọc / token vào**: prompt caching có còn trúng sau khi đổi phần đầu prompt?

## 2. Đo thế nào?

Spring AI đã có `gen_ai.client.token.usage`; thêm một `CallAdvisor` bọc **ngoài** chuỗi advisor để gắn `feature` và `prompt_version`:

```java
meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
```

- Đo **vào và ra riêng** vì giá khác nhau; `getTotalTokens()` không dùng tính tiền được.
- Advisor đặt **ngoài vòng gọi tool** để usage là tổng cộng dồn.

## 3. Phòng lần sau thế nào?

- Cảnh báo **"feature X vượt 150% trung bình 7 ngày"** bắt lỗi nhanh hơn hoá đơn cuối tháng.
- Prompt **bật tắt bằng cấu hình** để quay về bản cũ trong vài phút.
- **Giới hạn số lượt tool** và **độ dài lịch sử** gửi đi.

## Câu hỏi nối tiếp

- **Chi phí theo người dùng đặt ở đâu?** Không vào nhãn metric (cardinality); vào bảng cộng dồn theo ngày hoặc lấy từ trace.
- **Tính tiền ở đâu?** Lưu token, nhân bảng giá ở dashboard; giá hard-code trong code sẽ sai lặng lẽ.
- **Bẫy:** "Tổng token tăng nghĩa là traffic tăng." Thường là mỗi request to hơn, như phiên 30 lượt gửi 40.000 token vì cả lịch sử đi theo mỗi lượt.

::::deep[Vì sao lặp tool làm token tăng gần bình phương]
Mỗi vòng tool là một lần gọi model, và mỗi lần gọi gửi lại toàn bộ hội thoại cộng kết quả các tool trước. Nếu mỗi vòng thêm k token, n vòng tốn khoảng k × n(n+1)/2 token vào. Agent bị kẹt lặp 20 vòng thay vì 3 có thể tốn gấp ~35 lần. Giới hạn số vòng, phát hiện lặp cùng tool với cùng tham số, và cắt bớt kết quả tool dài trước khi đưa lại vào context.
::::
