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

Cache đáng dùng khi dữ liệu được đọc lại nhiều lần, nghiệp vụ chấp nhận số cũ, và nguồn chậm hơn cache đáng kể. Thiếu một điều kiện thì đừng thêm.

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

## 1. Cache vị trí GPS có hit rate gần bằng 0

App tài xế gửi toạ độ mỗi giây, còn khách xem bản đồ thì năm giây mới đọc một lần. Với cache-aside, giữa hai lần đọc key đã bị xoá năm lần, nên lần đọc nào cũng miss. DB không nhẹ đi mà mỗi lần đọc còn tốn thêm một lượt gọi Redis.

## 2. Trừ tồn kho phải dựa vào số trong DB

Kho còn một cái, cache có TTL 1 giây. Trong giây đó hai đơn cùng đọc thấy số 1 và cùng trừ, thế là bán quá số lượng. Việc kiểm và trừ phải nằm trong transaction ở DB:

```sql
UPDATE stock SET qty = qty - 1
WHERE product_id = 42 AND qty >= 1;   -- 0 dòng được sửa: hết hàng
```

Con số hiển thị trên trang sản phẩm thì vẫn cache được, vì cũ vài giây không gây sai đơn.

## 3. Cache che mất query thiếu index

Thêm index thì lần đọc nào cũng nhanh. Đặt cache lên trên thì lần miss vẫn chậm, và DB dần phụ thuộc vào cache. Hit rate 80% nghĩa là DB chỉ nhận 20% lượt đọc; Redis restart thì tải đọc tăng gấp năm và DB có thể sập theo. Hãy sửa query trước, rồi chỉ thêm cache khi DB vẫn chịu được lúc cache trống.

## Câu hỏi nối tiếp

- **Thay cache bằng gì?** Index đúng, read replica, hoặc bảng tổng hợp sẵn.
- **Dựa vào số liệu nào để quyết định?** Phân bố lượt đọc theo key. Nếu 20% key chiếm 80% lượt đọc thì cache có tác dụng.
- **Bẫy:** Cache theo URL mà quên user trong key thì người này thấy dữ liệu của người kia, lỗi này nặng hơn trang chậm nhiều.
