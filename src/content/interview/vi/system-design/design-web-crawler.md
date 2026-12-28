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
    - "500 worker cùng gọi một site: bị chặn IP, có thể làm sập site"
  answer: 3
  why: "Không có hàng đợi riêng theo host thì mọi worker cùng đánh một site. Frontier phải chia theo host và giới hạn mỗi host một kết nối, cách nhau vài giây, theo robots.txt."
  wrong:
    - "2 triệu URL chỉ tốn vài trăm MB, và frontier thường nằm trên đĩa. Chưa phải vấn đề lớn."
    - "Có thể xảy ra, nhưng chỉ tốn chỗ lưu và đã có hash nội dung chặn. Không nguy hiểm bằng bị chặn IP."
    - "Cùng một domain thì DNS chỉ tra một lần rồi cache, nên tải DNS còn nhẹ hơn."
---

## Trả lời ngắn

Frontier là kho URL chờ tải, giữ một hàng đợi cho mỗi host và cho tải theo nhịp của host đó.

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

## 1. Ước lượng 400 trang/s và 100 TB mỗi tháng

Một tháng có khoảng 2,6 triệu giây, nên 1 tỷ trang là gần 400 trang mỗi giây. Mỗi trang khoảng 100 KB thì tốn chừng 100 TB, nên HTML nằm ở object storage như S3, DB chỉ giữ URL và trạng thái.

## 2. Frontier chia hàng đợi theo host để không làm sập site

Giả sử hàng đợi chung có 2 triệu URL của cùng một domain. 500 worker cùng gọi một site thì site có thể sập, IP của crawler bị chặn.

Vì vậy mỗi host có hàng riêng, một kết nối, hai lần tải cách nhau 1–5 giây. Cache robots.txt theo host và làm theo `Disallow`, `Crawl-delay`. Trang quan trọng hoặc hay đổi được tải trước.

## 3. Loại URL trùng, nội dung trùng và trang sinh vô tận

`example.com/a` và `example.com/a#top` là một trang, nên chuẩn hoá URL trước khi hỏi Bloom filter. Bloom filter tốn ít RAM nhưng thỉnh thoảng báo nhầm "đã thấy" và bỏ sót một trang, chấp nhận được.

Hai URL khác nhau có thể trả về cùng nội dung, nên so hash trước khi lưu. Trang chỉ khác vài chữ thì dùng SimHash. Trang lịch có nút "tháng sau" vô tận, nên phải giới hạn độ sâu và số trang mỗi host.

## Câu hỏi nối tiếp

- **Worker chết khi đang tải thì sao?** URL lấy ra có lease, hết hạn thì quay lại frontier.
- **Khi nào tải lại một trang?** Theo tần suất thay đổi: trang báo mỗi giờ, trang tĩnh mỗi tháng.
- **Bẫy:** Thêm worker chưa chắc nhanh hơn, vì mỗi host có nhịp riêng. Mỗi host 2 giây một trang thì 400 trang/s cần khoảng 800 host song song.
