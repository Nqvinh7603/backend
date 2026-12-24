---
status: hidden
title: "Thiết kế web crawler tải 1 tỷ trang mỗi tháng: frontier, lịch sự với từng site và chống trùng?"
level: senior
access: pro
order: 650
subtopic: deep-designs
tags: [web-crawler, frontier, politeness, dedup, bloom-filter]
related: [cache-penetration-bloom-filter, back-of-envelope-qps-and-downtime, design-delayed-job-scheduler]
quiz:
  question: "Crawler có 500 worker. Hàng đợi URL chứa 2 triệu trang cùng một domain. Rủi ro lớn nhất là gì?"
  options:
    - "Bộ nhớ hàng đợi đầy vì URL quá dài"
    - "Trang trùng nội dung bị lưu hai lần"
    - "DNS trả chậm vì cùng một tên miền"
    - "500 worker cùng dội một site: bị chặn IP, có thể làm sập site"
  answer: 3
  why: "Không có hàng đợi riêng theo host thì mọi worker cùng đánh một site. Frontier phải chia theo host và giới hạn mỗi host một kết nối, cách nhau vài giây, theo robots.txt."
  wrong:
    - "2 triệu URL chỉ tốn vài trăm MB, và frontier thường nằm trên đĩa. Chưa phải vấn đề lớn."
    - "Có thể xảy ra, nhưng chỉ tốn chỗ lưu và đã có hash nội dung chặn. Không nguy hiểm bằng bị chặn IP."
    - "Cùng một domain thì DNS chỉ tra một lần rồi cache, nên tải DNS còn nhẹ hơn."
---

## Trả lời ngắn

**Frontier** (kho URL chờ tải) chia **hàng đợi theo host**, mỗi host một nhịp. URL đã thấy chặn bằng **Bloom filter**, trang trùng chặn bằng **hash nội dung**.

```mermaid
flowchart TD
  F["Frontier: ưu tiên, theo host"] --> W["Worker tải trang"]
  W --> S["Lưu HTML vào S3"]
  W --> P["Tách link"]
  P --> D["Đã thấy URL?"]
  D -->|"chưa"| F
```

**3 ý phải nói:**

1. Mỗi host một hàng, một nhịp, theo robots.txt.
2. Bloom filter chặn URL cũ, hash chặn trang trùng.
3. ~400 trang/s, ~100 TB/tháng.

## 1. Ước lượng ra con số nào?

Giống người phát tờ rơi: không gõ cửa một nhà 100 lần một phút. 1 tỷ trang/tháng ≈ **400 trang/s**; trang ~100 KB ≈ **100 TB/tháng**: lưu ở object storage, không ở DB.

## 2. Frontier gồm gì?

- **Ưu tiên**: trang hay đổi, trang quan trọng được tải trước.
- **Theo host**: mỗi host một hàng, worker chỉ lấy host đã tới lượt (cách 1–5 giây).
- **robots.txt**: cache theo host, tôn trọng `Disallow` và `Crawl-delay`.

## 3. Chống trùng và bẫy?

| Vấn đề | Cách làm |
| --- | --- |
| URL đã thấy | chuẩn hoá URL, Bloom filter (thi thoảng báo nhầm "đã thấy", chấp nhận) |
| Nội dung trùng | hash nội dung; gần trùng dùng SimHash |
| Bẫy lịch vô tận | giới hạn độ sâu và số trang mỗi host |

## Câu hỏi nối tiếp

- **Worker chết giữa chừng?** URL lấy ra có lease; hết hạn thì trả lại frontier.
- **Tải lại khi nào?** Theo tần suất đổi: báo mỗi giờ, trang tĩnh mỗi tháng.
- **Bẫy:** "Thêm worker là nhanh hơn." Nút thắt là nhịp mỗi host; cần nhiều host song song.
