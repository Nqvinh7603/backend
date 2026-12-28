---
title: "Resharding thế nào khi tăng số shard, consistent hashing và virtual node giúp gì?"
level: senior
access: max
order: 640
subtopic: partition-sharding
tags: [sharding, consistent-hashing, resharding]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, partition-vs-sharding]
quiz:
  question: "Dữ liệu đang chia theo `hash(key) % 8`, giờ tăng lên 12 máy và đổi thành `% 12`. Bao nhiêu dữ liệu phải di chuyển?"
  options:
    - "Chỉ khoảng 1/3 key chuyển sang 4 máy mới"
    - "Không key nào đổi chỗ, máy mới chỉ nhận key mới"
    - "Phần lớn key, khoảng 2/3, đổi máy và phải di chuyển"
    - "Chỉ key trên máy đầy nhất được chuyển đi"
  answer: 2
  why: "Với modulo, đổi N làm phần lớn key ra kết quả khác (8 → 12 khoảng 2/3). Con số 1/3 là của consistent hashing, chỉ di chuyển phần key máy mới nhận."
  wrong:
    - "1/3 là con số của consistent hashing. Với modulo, đổi `% 8` thành `% 12` làm khoảng 2/3 key ra kết quả khác."
    - "Công thức mới áp cho cả key cũ: đọc key cũ bằng `% 12` sẽ tìm sang máy khác, nên dữ liệu phải chuyển theo."
    - "Modulo không biết máy nào đầy; nơi ở của key chỉ do `hash(key) % N` quyết định."
---

## Trả lời ngắn

Với `hash % N`, đổi N là phần lớn key đổi chỗ. Nên chia sẵn nhiều shard logic rồi chuyển nguyên khối. Consistent hashing chỉ chuyển khoảng 1/(N+1) key khi thêm máy.

```mermaid
flowchart TD
  K["key"] -->|"hash % 1024"| L["Logical shard"]
  L -->|"bản đồ"| M["Máy vật lý"]
  M -->|"thêm máy"| X["Chuyển nguyên<br/>khối logical shard"]
```

**3 ý phải nói:**

1. `% N` đổi N là xáo trộn gần hết.
2. Chia sẵn 1.024 shard logic.
3. Virtual node giúp tải đều.

## 1. Từ 8 lên 12 máy, hai phần ba key đổi máy

Key có hash 13 đang ở máy 5 vì 13 % 8 = 5. Đổi công thức sang `% 12` thì nó phải ở máy 1.

Cứ 24 giá trị hash liên tiếp thì chỉ 8 giữ nguyên máy. Còn lại 2/3 phải chuyển, dù 4 máy mới chỉ cần nhận 1/3.

## 2. Chia sẵn 1.024 shard logic

Dùng `logical = hash(user_id) % 1024`, không đổi số 1.024 nữa. Một bản đồ ghi shard logic nào ở máy nào; 8 máy thì mỗi máy giữ 128. Lên 12 máy:

1. Chọn khoảng 1/3 shard logic cho 4 máy mới.
2. Copy bằng snapshot, rồi chạy CDC (đọc log thay đổi).
3. Từng nhóm: chặn ghi vài giây, chờ đuổi kịp, sửa bản đồ, mở ghi.

Nên chọn cách này cho database, vì bạn quyết được khối nào đi lúc nào.

## 3. Vòng băm và virtual node

Consistent hashing băm cả máy lẫn key lên một vòng tròn, key thuộc máy đầu tiên theo chiều kim đồng hồ. Máy thứ 9 chỉ lấy key ở đoạn ngay trước nó, trung bình 1/9.

Mỗi máy một điểm thì các đoạn rất lệch. Virtual node cho mỗi máy nhiều điểm, nên tải đều hơn, và máy chết thì phần của nó rải ra nhiều máy.

## Câu hỏi nối tiếp

- **Chọn bao nhiêu shard logic?** Dư ra ngay từ đầu, tăng về sau phải băm lại.
- **Hot key thì sao?** Consistent hashing không giúp được, một key nóng vẫn dồn vào một máy.
- **Bẫy:** Tưởng consistent hashing thì khỏi chuyển dữ liệu. Máy mới vẫn phải copy phần của nó, dễ nghẽn đúng lúc đang thiếu máy.
