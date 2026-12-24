---
title: "CDN là gì, hoạt động thế nào và giúp hệ thống những gì?"
level: junior
access: pro
order: 220
subtopic: building-blocks
tags: [cdn, edge, caching]
posts: [nguyen-tac-scalability-performance-availability]
related: [http-caching-cache-control-etag, what-is-cache-where-to-cache, overload-protection-traffic-spike]
quiz:
  question: "Trang `/account` trả thông tin riêng của từng user và đi qua CDN. Header `Cache-Control` nào hợp lý?"
  options:
    - "`private` hoặc `no-store`, để CDN không giữ response cá nhân"
    - "`public, max-age=31536000, immutable` để origin nhẹ nhất"
    - "`public, max-age=60`, vì TTL ngắn thì lộ dữ liệu cũng không sao"
    - "Không đặt header, CDN tự biết trang nào là trang cá nhân"
  answer: 0
  why: "CDN cache chung cho mọi người, nên response cá nhân bị cache là user này thấy dữ liệu của user khác, dù chỉ 60 giây. `immutable` một năm chỉ dành cho file có hash trong tên."
  wrong:
    - "Response `public` được CDN giữ và phát cho mọi người, nên user khác sẽ nhận trang account của bạn suốt một năm."
    - "Trong 60 giây đó CDN vẫn trả trang của user này cho user khác. TTL ngắn chỉ thu hẹp thời gian lộ."
    - "CDN không hiểu nội dung trang. Thiếu header, nó theo cấu hình mặc định và có thể cache luôn response cá nhân."
---

## Trả lời ngắn

**CDN** là mạng **máy chủ biên** (edge) giữ **bản sao nội dung** gần người dùng, thay vì mọi request về **origin**. Lợi ích: **nhanh hơn**, **origin nhẹ đi**, chắn **DDoS**.

```mermaid
flowchart TD
  U["Người dùng"] --> E{"Edge gần nhất<br/>có bản sao?"}
  E -->|"hit"| R["Trả ngay từ edge"]
  E -->|"miss"| O["Hỏi origin"]
  O -->|"lưu theo Cache-Control"| R
```




**3 ý phải nói:**

1. Hit trả từ edge, miss hỏi origin.
2. File có hash trong tên cache một năm.
3. Response cá nhân: `private` hoặc `no-store`.

## 1. Một request đi qua CDN thế nào?

Giống chuỗi cửa hàng tiện lợi: hàng có sẵn ở cửa hàng gần nhà, hết mới gọi kho tổng.

1. Người dùng được đưa tới **PoP** (điểm đặt máy chủ) gần nhất.
2. **Hit**: edge có bản còn hạn → trả ngay.
3. **Miss**: edge hỏi origin, lưu lại theo header **`Cache-Control`**, rồi trả.

## 2. Cache cái gì, bao lâu?

| Nội dung | Header |
|---|---|
| JS/CSS có hash (`app.3f9a.js`) | `max-age=31536000, immutable` |
| Trang công khai | `s-maxage=60` |
| Response theo người dùng | `private` hoặc `no-store` |

CDN cache **chung cho mọi người**: response cá nhân bị cache là người này thấy dữ liệu người kia.

## 3. Đổi nội dung thì xoá cache thế nào?

- **Đổi tên file** (có hash): chắc nhất.
- **Purge** (xoá) qua API của CDN, mất vài giây tới vài phút.
- **TTL ngắn** cho nội dung khó đoán lúc nào đổi.

## Câu hỏi nối tiếp

- **CDN cache API được không?** Được với GET công khai, giống nhau cho mọi người, TTL ngắn.
- **Hit rate thấp vì sao?** Cache key chứa query vô nghĩa như `?utm_source=`.
- **Bẫy:** "Có CDN thì origin khỏi chịu tải." Purge toàn bộ là dồn hết traffic về origin.
