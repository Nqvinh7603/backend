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

Tính sẵn top 5 gợi ý cho từng prefix (phần chữ đã gõ), mỗi request chỉ là một lần tra. Job chạy nền cập nhật bảng này từ log tìm kiếm.

```mermaid
flowchart TD
  L["Log tìm kiếm"] --> A["Job tổng hợp mỗi giờ"]
  A --> T["Bảng prefix → top 5"]
  C["Client: chờ 150 ms"] --> S["Service gợi ý"]
  S --> T
```

**3 ý phải nói:**

1. Tra top 5 tính sẵn, không duyệt cây.
2. Đường ghi tách khỏi đường đọc.
3. Client debounce và cache kết quả.

## 1. Lưu sẵn top 5 cho từng prefix

Người dùng gõ "ca", và có thể hàng chục nghìn từ khoá bắt đầu như vậy. Nếu lúc này mới duyệt hết nhánh "ca" của trie (cây chữ cái) rồi sắp theo độ phổ biến thì prefix càng ngắn càng chậm.

Nên bắt đầu với bảng `prefix → top5` trong Redis để nhiều instance đọc chung. Trie trong RAM bớt một lượt gọi mạng nhưng dữ liệu phải vừa một máy. Cần chịu được lỗi gõ thì dùng completion suggester của Elasticsearch.

## 2. Job mỗi giờ tính lại tần suất từ log tìm kiếm

Mỗi lượt tìm được ghi vào Kafka. Cứ mỗi giờ, job đếm lại, lọc từ cấm và chỉ cập nhật những prefix có thay đổi.

Đừng cập nhật trie ngay trong lượt tìm kiếm. Nhiều request cùng tăng bộ đếm ở các node gần gốc sẽ tranh khoá, làm chậm cả người đang đọc.

## 3. Debounce 150 ms và cache prefix ngắn ở CDN

Gõ "camera" là 6 phím. Client chờ ngừng gõ khoảng 150 ms rồi mới gọi API (debounce), nên gõ liền một mạch thì chỉ có một request. Prefix ngắn như "a", "b" ai cũng gõ, nên cache ở trình duyệt và CDN.

## Câu hỏi nối tiếp

- **Từ khoá vừa nổi lên trong 5 phút thì sao?** Thêm luồng đếm thời gian thực rồi trộn với bảng mỗi giờ.
- **Cá nhân hoá thế nào?** Lấy top chung trước, rồi trộn lịch sử của người dùng ở service.
- **Bẫy:** `LIKE 'abc%'` có index vẫn chậm với prefix ngắn. Database vẫn phải đọc hết các từ khớp rồi sắp theo độ phổ biến ở mỗi lần gõ.
