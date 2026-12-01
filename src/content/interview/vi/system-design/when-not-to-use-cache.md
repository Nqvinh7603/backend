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
---

## Trả lời ngắn

Cache chỉ đáng khi **cùng dữ liệu được đọc lại nhiều lần**, nghiệp vụ **chấp nhận dữ liệu cũ** một lúc, và nguồn **đắt hơn hẳn** cache. Thiếu một trong ba điều đó thì cache chỉ thêm độ phức tạp.

```mermaid
flowchart TD
  Q{"Đủ 3 điều kiện?"} -->|"thiếu một"| N["Không cache"]
  Q -->|"đủ"| S{"Chậm do query tệ?"}
  S -->|"có"| F["Sửa query, index trước"]
  S -->|"không"| C["Cache, DB vẫn<br/>trụ khi cache trống"]
```

**3 ý phải nói:**

1. Tránh cache khi **ghi nhiều hơn đọc**, key phân tán ít đọc lại, hoặc **nguồn vốn đã nhanh**.
2. **Quyết định cần dữ liệu mới nhất** (trừ tồn kho, kiểm số dư, quyền vừa thu hồi) phải **đọc nguồn** trong transaction; cache chỉ để hiển thị.
3. **Sửa query trước khi cache nó**, và hỏi: **cache trống thì DB có trụ được không** (tránh avalanche).

## 1. Kiểm tra nhanh trước khi thêm cache?

| Câu hỏi | Trả lời "không" nghĩa là |
|---|---|
| Một key được đọc lại nhiều lần trước khi đổi? | Hit rate thấp, cache vô ích |
| Nghiệp vụ chấp nhận dữ liệu cũ vài giây? | Mọi lần đọc phải tới nguồn |
| Đọc từ nguồn chậm hoặc đắt hơn đáng kể? | Cache chỉ thêm một hop mạng |
| DB trụ được khi cache trống hoàn toàn? | Cache đã thành phụ thuộc bắt buộc |

## 2. Những trường hợp cụ thể nên tránh?

- **Ghi nhiều hơn đọc**: vị trí GPS mỗi giây, telemetry. Mỗi lần ghi phải xoá cache, gần như không lần đọc nào trúng.
- **Quyết định cần dữ liệu mới nhất**: trừ tồn kho, kiểm số dư, kiểm quyền vừa bị thu hồi. Đọc cache để hiển thị được, **quyết định phải đọc nguồn** trong transaction.
- **Dữ liệu cá nhân hoá, phân tán**: kết quả tìm kiếm theo tổ hợp bộ lọc, mỗi tổ hợp chỉ một người xem.
- **Query chậm do thiếu index hoặc N+1**: sửa query rẻ hơn và không có rủi ro dữ liệu cũ.
- **Dữ liệu nhạy cảm** mà cache không có mã hoá, phân quyền, audit như DB.

## 3. Cache gây sự cố thế nào khi dùng sai chỗ?

- **Phụ thuộc ngầm về capacity**: DB chỉ chịu 20% tải, Redis restart là DB sập theo (avalanche).
- **Lỗi khó tái hiện**: người dùng thấy dữ liệu cũ, chỉ ở vài pod (local cache), chỉ một lúc.
- **Bug phân quyền**: cache response theo URL mà quên user/tenant trong key, người này thấy dữ liệu người kia.

## Câu hỏi nối tiếp

- **Thay cache bằng gì?** Index đúng, read replica, materialized view hoặc bảng tổng hợp sẵn, tăng tài nguyên DB.
- **Có số liệu nào để quyết định?** Đo phân bố truy cập: nếu 20% key chiếm 80% lượt đọc thì cache hiệu quả; phân bố đều thì không.
- **Bẫy:** "Cache cho chắc, sau này cần thì có." Mỗi cache là một nguồn dữ liệu cũ và một điểm phải invalidation; thêm khi có số đo, không thêm phòng xa.

::::deep[Câu trả lời mẫu khoảng 45 giây]
> "Trước khi thêm cache em xét ba điều: một key có được đọc lại nhiều lần trước khi đổi không, nghiệp vụ chấp nhận dữ liệu cũ bao lâu, và nguồn có đắt hơn cache đáng kể không. Em không cache dữ liệu ghi liên tục như vị trí tài xế, không đọc cache cho quyết định như trừ tồn kho hay kiểm số dư, và nếu API chậm vì thiếu index thì sửa index trước. Ở dự án cũ, đội thêm Redis cho trang lịch sử giao dịch nhưng hit rate chỉ 8% vì mỗi người xem lịch sử của riêng mình vài lần một tháng; bỏ cache, thêm composite index `(user_id, created_at)` thì p99 từ 900 ms xuống 40 ms. Và nếu có cache, em luôn kiểm tra DB trụ được khi cache trống, bằng giới hạn tải hoặc warm-up."
::::
