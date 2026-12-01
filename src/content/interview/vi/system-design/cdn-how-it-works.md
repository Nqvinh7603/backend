---
title: "CDN là gì, hoạt động thế nào và giúp hệ thống những gì?"
level: junior
access: free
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
---

## Trả lời ngắn

**CDN** là mạng **máy chủ biên** (edge) khắp thế giới, giữ **bản sao nội dung** gần người dùng thay vì để mọi request chạy về **origin**. Lợi ích: **tải nhanh hơn**, **origin nhẹ đi**, và lớp chắn **DDoS/WAF** ở biên.

```mermaid
flowchart TD
  U["Người dùng"] --> E{"Edge gần nhất<br/>có bản sao?"}
  E -->|"hit"| R["Trả ngay từ edge"]
  E -->|"miss"| O["Hỏi origin"]
  O -->|"lưu theo Cache-Control"| R
```

**3 ý phải nói:**

1. **Hit** trả ngay từ edge; **miss** hỏi origin rồi lưu lại theo **`Cache-Control`**.
2. File có **hash trong tên**: cache một năm (`immutable`); HTML, trang công khai: **TTL ngắn hoặc purge**.
3. **Không để CDN giữ response cá nhân** (`private`/`no-store`); purge toàn bộ vẫn dồn tải về origin.

## 1. Một request đi qua CDN thế nào?

1. DNS (hoặc anycast) đưa người dùng tới **PoP** (điểm hiện diện) gần nhất.
2. **Hit**: edge có bản còn hạn → trả ngay.
3. **Miss** hoặc hết hạn: edge hỏi origin (có thể qua một tầng **origin shield** để origin chỉ bị hỏi một lần), lưu lại theo header cache, rồi trả.

Thời hạn do origin quyết định qua `Cache-Control` (`max-age`, `s-maxage` riêng cho cache dùng chung).

## 2. Cache cái gì, bao lâu?

| Nội dung | Header gợi ý | Ghi chú |
|---|---|---|
| JS/CSS/ảnh có hash trong tên (`app.3f9a.js`) | `max-age=31536000, immutable` | Đổi nội dung là đổi tên, không cần purge |
| Trang công khai, ít đổi | `s-maxage=60, stale-while-revalidate=300` | Edge giữ ngắn, vẫn phục vụ bản cũ trong lúc làm mới |
| Response theo người dùng | `private` hoặc `no-store` | Không bao giờ để CDN giữ |

## 3. Đổi nội dung thì xoá cache thế nào?

- **Đổi URL** (versioned filename): cách chắc nhất, bản cũ tự hết hạn.
- **Purge** qua API của CDN: cho trang HTML, ảnh đã sửa; mất vài giây tới vài phút để lan hết PoP.
- **TTL ngắn** cho nội dung khó đoán lúc nào đổi.

## 4. Lỗi hay gặp?

- CDN **cache nhầm response cá nhân** (có `Set-Cookie`, dữ liệu tài khoản) → người khác thấy dữ liệu của bạn.
- **Cache key** chứa query string vô nghĩa (`?utm_source=`) → hit rate thấp.
- Quên header **`Vary`** khi response khác nhau theo `Accept-Encoding` hay ngôn ngữ.

## Câu hỏi nối tiếp

- **Push CDN khác pull CDN?** Pull: edge tự lấy từ origin khi miss (phổ biến). Push: bạn chủ động tải nội dung lên CDN (file lớn, ít đổi).
- **CDN cache API được không?** Được với GET công khai, giống nhau cho mọi người (danh mục, giá niêm yết) và TTL ngắn.
- **Bẫy:** "Có CDN thì origin không cần chịu tải." Purge toàn bộ hay TTL hết cùng lúc là dồn hết traffic về origin; vẫn cần origin shield và giới hạn tải.

::::deep[CDN làm được nhiều hơn cache]
CDN hiện đại còn kết thúc TLS và HTTP/3 ở biên, nén Brotli, tối ưu ảnh theo thiết bị, chặn bot và DDoS L3–L7, áp WAF, và chạy code ở biên (Cloudflare Workers, CloudFront Functions) để rewrite, A/B test, kiểm token trước khi request về origin. Origin nên **chỉ nhận traffic từ CDN** (allowlist IP hoặc header bí mật), nếu không kẻ tấn công vòng qua CDN đánh thẳng vào origin.
::::
