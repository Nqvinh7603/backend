---
status: hidden
title: "Thiết kế gợi ý tìm kiếm (autocomplete): trả top 5 gợi ý dưới 100 ms khi người dùng gõ từng chữ?"
level: senior
access: pro
order: 630
subtopic: deep-designs
tags: [autocomplete, trie, top-k, search]
posts: [tim-kiem-lai-full-text-vector-rerank]
related: [design-realtime-leaderboard, cdn-how-it-works, when-not-to-use-cache]
quiz:
  question: "Autocomplete chậm vì mỗi phím gõ phải duyệt cả cây trie để tìm 5 gợi ý phổ biến nhất. Sửa thế nào?"
  options:
    - "Bỏ trie, chạy `LIKE 'abc%'` trên bảng từ khoá"
    - "Tăng RAM cho server để duyệt cây nhanh hơn"
    - "Lưu sẵn top 5 ở mỗi node prefix, cập nhật định kỳ"
    - "Gọi API ngay mỗi phím, không chờ người dùng dừng gõ"
  answer: 2
  why: "Duyệt cả cây con mỗi lần là đắt. Tính sẵn top-k cho từng prefix biến truy vấn thành một lần tra. `LIKE` trên bảng lớn vẫn phải đếm và sắp, còn gọi mỗi phím chỉ làm tải tăng."
  wrong:
    - "`LIKE 'abc%'` vẫn phải lấy mọi từ khoá khớp prefix rồi sắp theo độ phổ biến ở mỗi phím gõ."
    - "Duyệt cây chậm vì số node phải đi qua, tức là tốn CPU. Thêm RAM không giảm số node đó."
    - "Gọi mỗi phím chỉ tăng số request, mỗi request vẫn duyệt cả cây con. Debounce mới là cách giảm tải."
---

## Trả lời ngắn

Tính sẵn **top 5 cho từng prefix** (đoạn đầu chữ), tra một lần. Tần suất tìm kiếm được tổng hợp **offline** rồi đẩy bản mới định kỳ.

```mermaid
flowchart TD
  L["Log tìm kiếm"] --> A["Job tổng hợp mỗi giờ"]
  A --> T["Bảng prefix → top 5"]
  C["Client: chờ 150 ms"] --> S["Service gợi ý"]
  S --> T
```

**3 ý phải nói:**

1. Tra top-k tính sẵn, không duyệt cây khi đọc.
2. Đường ghi offline, tách khỏi đường đọc.
3. Client debounce và cache kết quả.

## 1. Trie hay bảng prefix?

Giống mục lục từ điển: mở chữ "ca" là thấy ngay 5 từ hay tra nhất, không lật cả cuốn.

| Cách | Hợp khi |
| --- | --- |
| Trie (cây chữ cái) trong RAM | dữ liệu vừa một máy |
| Bảng `prefix → top5` trong Redis | nhiều máy đọc chung |
| Elasticsearch completion | cần sửa lỗi gõ, nhiều ngôn ngữ |

## 2. Cập nhật tần suất thế nào?

- Ghi log tìm kiếm vào Kafka; job mỗi giờ đếm, tính lại top 5 cho prefix bị ảnh hưởng.
- Không sửa trie theo từng lượt tìm: ghi đồng thời làm khoá cả cây.
- Lọc từ cấm trước khi đẩy bản mới.

## 3. Giảm tải từ client?

- **Debounce** (chờ người dùng dừng gõ ~150 ms) rồi mới gọi API.
- Cache trình duyệt và CDN cho prefix ngắn: "a", "b" ai cũng gõ.

## Câu hỏi nối tiếp

- **Xu hướng nóng trong 5 phút?** Thêm luồng đếm thời gian thực, trộn với bảng mỗi giờ.
- **Cá nhân hoá?** Trộn lịch sử của người dùng ở service, sau khi lấy top chung.
- **Bẫy:** "`LIKE 'abc%'` có index là đủ." Vẫn phải đếm và sắp mỗi lần gõ.
