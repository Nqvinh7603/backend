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

Với `hash % N`, **đổi N làm phần lớn key đổi chỗ**. Cách thực tế: **chia trước nhiều shard logic** rồi chỉ chuyển nguyên khối. **Consistent hashing** chỉ chuyển khoảng **1/(N+1)** key khi thêm máy.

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

## 1. Vì sao `hash % N` khó mở rộng?

Giống chia học sinh vào lớp theo "số thứ tự chia cho số lớp lấy dư": mở thêm lớp là gần như cả trường phải đổi lớp.

| Đổi số máy | Key phải đổi chỗ |
|---|---|
| 8 → 12 với `% N` | khoảng 2/3 |
| Consistent hashing, N → N+1 | khoảng 1/(N+1) |

## 2. Resharding 8 → 12 bằng shard logic thế nào?

1. `logical = hash(user_id) % 1024`; ban đầu mỗi máy giữ 128 shard logic.
2. Chọn khoảng 1/3 shard logic chuyển sang 4 máy mới; copy bằng snapshot + CDC (đọc log thay đổi).
3. Cutover từng nhóm: chặn ghi vài giây, chờ đuổi kịp, đổi bản đồ, mở ghi.

## 3. Consistent hashing và virtual node chạy ra sao?

- Máy và key đều được băm lên một **vòng tròn**; key thuộc máy đầu tiên theo chiều kim đồng hồ.
- Thêm máy: chỉ key trong đoạn vòng của nó chuyển sang.
- **Virtual node**: mỗi máy thật thành nhiều điểm trên vòng, nên tải đều hơn và máy chết thì phần dồn rải ra nhiều máy.

## Câu hỏi nối tiếp

- **Chọn bao nhiêu shard logic?** Đủ lớn ngay từ đầu (lũy thừa của 2): rẻ lúc đầu, cứu bạn về sau.
- **Hot key thì sao?** Consistent hashing chia đều key, không chia đều tải khi một key nóng.
- **Bẫy:** "Consistent hashing loại bỏ việc di chuyển dữ liệu." Nó chỉ giảm lượng phải di chuyển.
