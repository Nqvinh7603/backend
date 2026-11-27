---
title: "Hoá đơn LLM tăng từ 1.200 USD lên 9.800 USD trong một tháng và không ai chỉ ra được endpoint nào. Bạn điều tra và phòng lần sau thế nào?"
level: senior
access: pro
order: 270
tags: [llm, cost, observability, incident]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-prompt-content-logging-pii, prompt-regression-ci-gate-and-model-alias]
---

## Trả lời ngắn

Tôi tách token theo feature, model và phiên bản prompt, rồi xem phân phối token vào mỗi request chứ không chỉ tổng. Nguyên nhân hay gặp là ngữ cảnh phình: lịch sử hội thoại nhét nguyên vào mỗi lượt, RAG lấy quá nhiều đoạn, agent lặp tool. Phòng lần sau bằng metric token có nhãn `feature` và `prompt_version`, cảnh báo theo ngân sách ngày, và trace có token theo từng span.

## Giải thích sâu

### Thứ tự điều tra

1. Token vào và ra theo feature × model, quy ra tiền: thấy ngay feature nào tăng.
2. p50/p95 token vào mỗi request của feature đó: tổng tăng vì nhiều request hơn hay vì mỗi request to hơn.
3. Số lượt chat mỗi request: agent lặp tool làm token tăng gần như bình phương theo số lượt, vì lượt nào cũng gửi lại hội thoại.
4. So theo `prompt_version`: thời điểm tăng có trùng một lần đổi prompt không.
5. Tỉ lệ cache đọc trên token vào: prompt caching có còn trúng không sau khi đổi phần đầu prompt.

### Đo thế nào

Spring AI đã có `gen_ai.client.token.usage`; thêm một `CallAdvisor` bọc ngoài chuỗi advisor để gắn `feature` và `prompt_version` lấy từ advisor context:

```java
meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
```

Đo token vào và ra riêng vì giá khác nhau; `getTotalTokens()` không dùng tính tiền được. Đặt advisor ở ngoài vòng gọi tool để usage là tổng cộng dồn.

### Phòng lần sau

- Cảnh báo "feature X vượt 150% trung bình 7 ngày" bắt lỗi nhanh hơn hoá đơn cuối tháng.
- Prompt bật tắt bằng cấu hình để quay về bản cũ trong vài phút.
- Giới hạn số lượt tool và độ dài lịch sử gửi đi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc lỗi cardinality: chi phí theo người dùng không đặt vào nhãn metric mà vào bảng cộng dồn theo ngày hoặc lấy từ trace.
- Nối tiếp: "Tính tiền ở đâu?" → lưu token, nhân bảng giá ở dashboard; giá hard-code trong code sẽ sai lặng lẽ.
- Kể một số liệu cụ thể: phiên 30 lượt gửi 40.000 token vì cả lịch sử đi theo mỗi lượt.
