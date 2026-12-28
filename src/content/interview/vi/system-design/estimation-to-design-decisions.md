---
status: hidden
title: "Ước lượng xong 30K QPS đọc, bạn ra quyết định thiết kế gì tiếp theo?"
level: senior
access: pro
order: 330
subtopic: estimation
tier: extended
tags: [estimation, caching, scalability]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, littles-law-capacity-estimation, design-url-shortener]
quiz:
  question: "Ước lượng ra 30K QPS đọc, và cache đạt hit rate ~95%. DB thật sự phải chịu khoảng bao nhiêu QPS đọc?"
  options:
    - "30K QPS, vì cache không làm giảm tải đọc"
    - "Khoảng 28,5K QPS"
    - "Khoảng 15K QPS"
    - "Khoảng 1,5K QPS"
  answer: 3
  why: "Chỉ phần miss đi xuống DB: 5% × 30K = 1,5K QPS, vừa sức một DB có read replica. Nhầm 95% là phần đi xuống DB sẽ ra 28,5K và dẫn tới shard không cần thiết."
  wrong:
    - "Request trúng cache được trả ngay từ cache, không xuống DB. Đó chính là tác dụng của cache."
    - "28,5K là 95% của 30K, tức phần trúng cache. Phần xuống DB là 5% còn lại."
    - "15K ứng với hit rate 50%. Hit rate 95% thì chỉ 5% request bị miss."
---

## Trả lời ngắn

30K QPS đọc là quá nhiều để dồn vào một DB, nên đặt cache phía trước. Hit rate khoảng 95% thì DB chỉ còn nhận khoảng 1,5K QPS.

```mermaid
flowchart TD
  A["30K QPS đọc"] -->|"vượt một DB"| B["Cache, hit rate 95%"]
  B --> C["DB còn ~1,5K QPS"]
  C --> D["1 primary, 2 replica"]
  A -->|"nhiều instance"| E["App stateless sau LB"]
```

**3 ý phải nói:**

1. Mỗi con số dẫn tới một quyết định.
2. DB chỉ chịu phần miss.
3. Dư cho thứ khó đổi, sát cho thứ co giãn.

## 1. Từ 30K QPS đọc tới cache và hai replica

30K QPS đọc đứng cạnh 300 QPS ghi là tỉ lệ 100:1, vậy phần cần tối ưu là đường đọc. Đặt cache trước DB, giả sử hit rate 95%, thì phần còn lọt xuống DB là 5% × 30K = 1,5K QPS.

Mức này một primary và hai replica gánh được, chưa cần shard. App thì giữ stateless để thêm instance sau load balancer.

Nhầm 95% là phần xuống DB thì ra 28,5K QPS, và bạn sẽ đề xuất shard khi không cần.

## 2. Ước lượng dư cho partition Kafka, sát cho số instance

Số partition Kafka (tăng thì key đổi partition), độ dài ID và shard key rất tốn công đổi về sau, nên ước lượng dư cho vài năm tới.

Số instance và cỡ cache dễ đổi hơn nhiều, nên tính sát nhu cầu hiện tại rồi tăng khi cần.

## 3. Tính số connection DB bằng Little's Law

```text
đồng thời = QPS × thời gian xử lý
1,5K QPS miss × 20 ms = 30 connection DB
```

30 connection bận cùng lúc là con số hợp lý với một DB có replica, nên thiết kế khớp. Nếu phép tính ra vài nghìn connection thì phải quay lại xem hit rate hoặc thời gian query.

## Câu hỏi nối tiếp

- **Cache chết thì sao?** 30K QPS dồn thẳng vào DB, với 20 ms mỗi query là cần 600 connection. Phải giới hạn tải xuống DB và nạp lại cache dần dần.
- **Hit rate từ 90% lên 95% có đáng không?** Đáng. Miss giảm từ 10% xuống 5%, tải DB giảm một nửa.
- **Bẫy:** Thấy QPS lớn rồi đề xuất microservices thì DB vẫn nhận đúng từng ấy query. Tải đọc được giải bằng cache, replica và app stateless.
