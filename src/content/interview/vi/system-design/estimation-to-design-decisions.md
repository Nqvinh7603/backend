---
title: "Ước lượng xong 30K QPS đọc, bạn ra quyết định thiết kế gì tiếp theo?"
level: senior
access: pro
order: 230
subtopic: estimation
tags: [estimation, caching, scalability]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, littles-law-capacity-estimation, design-url-shortener]
---

## Trả lời ngắn

Con số chỉ có ý nghĩa khi **nó đổi được thiết kế**. 30K QPS đọc vượt sức một DB đơn lẻ, nên cần **cache** (Redis, CDN) với hit rate ~90–95% để DB chỉ còn **1,5–3K QPS**, cộng read replica và nhiều instance stateless sau load balancer. Đồng thời xem tỉ lệ đọc/ghi, working set và dư bao nhiêu cho đỉnh.

## 1. Từ con số ra quyết định thế nào?

| Con số | Hệ quả thiết kế |
|---|---|
| 30K QPS đọc, 300 QPS ghi | Read-heavy 100:1 → tối ưu đường đọc, cache-aside |
| Working set 20% hot ≈ 50 GB | Vừa cụm Redis vài node → cache được |
| Hit rate 95% → DB 1,5K QPS | Một primary + 2 replica, chưa cần shard |
| 300 QPS ghi × 1 KB × 5 năm ≈ 50 TB | Vượt một node lâu dài → kế hoạch shard/partition |
| p99 < 50 ms | Không gọi đồng bộ chuỗi dài, cache gần client |

Nói theo mẫu **"vì X nên Y"**: đừng ước lượng rồi bỏ đó.

## 2. Ước lượng thừa hay sát?

| Ước lượng **thừa** | Ước lượng **sát** |
|---|---|
| Thứ khó đổi sau: số partition Kafka, độ dài ID/mã, khoá shard, dung lượng dài hạn | Thứ co giãn được và tốn tiền ngay: số instance, kích thước cache, autoscaling |
| Dư ~10 lần cho schema/ID | Dư 2–3 lần cho đỉnh |

## 3. Kiểm tra chéo bằng Little's Law

```text
đồng thời = QPS × thời gian xử lý
30K QPS × 5 ms (Redis)       = 150 request đồng thời   // rất dễ
1,5K QPS miss × 20 ms (DB)   = 30 connection           // cần pool tương ứng
```

## Tóm tắt

- Mỗi con số phải dẫn tới một quyết định.
- Read-heavy → cache-aside, hit rate kéo tải DB xuống.
- Thừa cho thứ khó đổi, sát cho thứ co giãn.
- Little's Law kiểm tra connection và thread.

## Câu hỏi nối tiếp

- **Cache chết thì sao?** 30K QPS dội thẳng DB; cần request coalescing, giới hạn tải, warm-up.
- **Quyết định nào cần cẩn thận nhất?** Cái không đảo ngược được (sharding key), khác với cái đảo ngược được (số instance).
- **Bẫy:** "QPS lớn thì phải microservices." Quy mô chủ yếu giải bằng cache, replica và stateless scaling, không phải tách service.

::::deep[Vì sao hit rate quan trọng hơn bạn nghĩ]
Tải DB tỉ lệ với **miss rate**, không phải hit rate. Từ 90% lên 95% nghe như tăng 5%, nhưng miss giảm từ 10% xuống 5%: tải DB **giảm một nửa** (3K → 1,5K QPS). Ngược lại, khi cache khởi động lạnh hay bị xoá, miss rate có thể về gần 100% trong vài phút, nên cần warm-up và giới hạn tải trước khi coi cache là "luôn có".
::::
