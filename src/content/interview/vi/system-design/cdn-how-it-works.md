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

CDN là mạng máy chủ đặt gần người dùng (edge), giữ bản sao nội dung để bớt request về server gốc (origin). Trang tải nhanh hơn, origin nhẹ tải, chắn bớt DDoS.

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

## 1. Edge trả bản sao khi hit, hỏi origin khi miss

Trình duyệt ở Hà Nội tải `app.3f9a.js`, còn origin đặt ở Singapore. CDN đưa request tới cụm máy chủ gần nhất, gọi là PoP:

1. Edge tìm bản sao còn hạn. Có (hit) thì trả ngay.
2. Không có (miss) thì edge hỏi origin, lưu lại theo header `Cache-Control` rồi trả cho trình duyệt.

Người sau tải cùng file sẽ được hit.

## 2. Header `Cache-Control` cho từng loại nội dung

| Nội dung | Header |
|---|---|
| JS/CSS có hash (`app.3f9a.js`) | `max-age=31536000, immutable` |
| Trang công khai | `s-maxage=60` |
| Response theo người dùng | `private` hoặc `no-store` |

Cache của CDN dùng chung cho mọi người. Nếu `/account` bị đặt `public, max-age=60`, trong 60 giây đó người khác mở trang có thể thấy thông tin của bạn. Bỏ trống header thì CDN theo cấu hình mặc định, có thể cache nhầm.

## 3. Đổi tên file chắc chắn hơn purge cache

Sửa code JS thì hash trong tên đổi theo, trình duyệt xin một URL mới nên không thể nhận bản cũ. Vì vậy file có hash được cache cả năm.

Trang HTML phải giữ nguyên URL, nên dùng TTL ngắn hoặc gọi API purge của CDN sau khi cập nhật. Purge mất vài giây tới vài phút và không xoá được bản trong trình duyệt.

## Câu hỏi nối tiếp

- **CDN cache API được không?** Được, với GET công khai giống nhau cho mọi người và TTL ngắn.
- **Vì sao hit rate thấp?** Thường do cache key chứa query thừa như `?utm_source=`.
- **Bẫy:** Purge toàn bộ giữa giờ cao điểm làm mọi request cùng miss và dồn về origin. Chỉ purge những URL vừa đổi.
