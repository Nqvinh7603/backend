---
title: "Trong những trường hợp nào KHÔNG nên dùng cache khi thiết kế hệ thống?"
level: mid
access: pro
order: 240
subtopic: building-blocks
tags: [cache, trade-off, consistency]
posts: [cache-aside-va-invalidation, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [what-is-cache-where-to-cache, cache-db-consistency-race, cache-ttl-too-short-too-long, slow-service-optimization-order]
quiz:
  question: "Lúc đặt hàng, hệ thống cần số tồn kho để quyết định có trừ được không. Đọc số đó từ đâu?"
  options:
    - "Từ cache, vì tồn kho được đọc rất nhiều lần"
    - "Từ nguồn trong transaction; cache chỉ để hiển thị"
    - "Từ cache với TTL 1 giây là đủ chính xác"
    - "Từ CDN để giảm tải cho DB"
  answer: 1
  why: "Quyết định cần dữ liệu mới nhất phải đọc nguồn trong transaction, vì cache dù TTL 1 giây vẫn có thể cũ và gây bán quá số lượng. Cache vẫn hợp cho con số hiển thị trên trang sản phẩm."
  wrong:
    - "Đọc nhiều là lý do để cache con số hiển thị. Quyết định trừ kho thì cần số mới nhất, mà cache có thể đã cũ."
    - "Trong 1 giây đó nhiều đơn có thể cùng thấy còn hàng và cùng trừ, dẫn tới bán quá số lượng."
    - "CDN cache response chung cho mọi người, còn cũ hơn cả cache ứng dụng và không tham gia transaction."
---

## Trả lời ngắn

Cache chỉ đáng khi dữ liệu **được đọc lại nhiều lần**, nghiệp vụ **chấp nhận dữ liệu cũ**, và nguồn **đắt hơn hẳn** cache. Thiếu một điều là thêm phức tạp.

```mermaid
flowchart TD
  Q{"Đủ 3 điều kiện?"} -->|"thiếu một"| N["Không cache"]
  Q -->|"đủ"| S{"Chậm do query tệ?"}
  S -->|"có"| F["Sửa query, index trước"]
  S -->|"không"| C["Cache, DB vẫn<br/>trụ khi cache trống"]
```




**3 ý phải nói:**

1. Ghi nhiều hơn đọc thì đừng cache.
2. Quyết định quan trọng đọc nguồn.
3. Sửa query trước khi cache.

## 1. Kiểm tra nhanh trước khi thêm cache?

Giống ghi chép giá vàng lên bảng: tiện để khách xem, nhưng lúc thật sự mua bán phải hỏi giá mới nhất.

| Câu hỏi | Trả lời "không" nghĩa là |
|---|---|
| Key được đọc lại nhiều lần? | Hit rate thấp |
| Chấp nhận dữ liệu cũ vài giây? | Phải đọc nguồn |
| Nguồn chậm hơn đáng kể? | Cache chỉ thêm một bước mạng |

## 2. Những trường hợp nên tránh?

- **Ghi nhiều hơn đọc**: vị trí GPS mỗi giây.
- **Quyết định cần dữ liệu mới nhất**: trừ tồn kho, kiểm số dư. Cache dù TTL 1 giây vẫn có thể cũ và gây **bán quá số lượng**; đọc **nguồn trong transaction**, cache chỉ để hiển thị.
- **Query chậm do thiếu index**: sửa query rẻ hơn.

## 3. Cache dùng sai gây sự cố gì?

- **Avalanche**: DB chỉ chịu 20% tải, Redis restart là DB sập theo.
- **Lộ dữ liệu**: cache theo URL quên user trong key, người này thấy dữ liệu người kia.

## Câu hỏi nối tiếp

- **Thay cache bằng gì?** Index đúng, read replica, bảng tổng hợp sẵn.
- **Số liệu nào để quyết định?** 20% key chiếm 80% lượt đọc thì cache hiệu quả.
- **Bẫy:** "Cache cho chắc, sau này cần thì có." Mỗi cache là thêm một nguồn dữ liệu cũ.
