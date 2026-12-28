---
title: "Cache-aside hoạt động thế nào và vì sao cache hit rate quan trọng?"
level: junior
access: free
order: 120
subtopic: cache-basics
tags: [cache-aside, hit-rate]
posts: [cache-aside-va-invalidation]
related: [cache-write-strategies, cache-invalidation-delete-vs-update, cache-db-consistency-race, spring-cache-cacheable-redis]
quiz:
  question: "Một service nhận 10.000 QPS đọc qua cache-aside. Hit rate giảm từ 99% xuống 95%. Tải đọc dồn xuống DB thay đổi thế nào?"
  options:
    - "Tăng khoảng 4%, vì hit rate chỉ giảm 4 điểm"
    - "Không đổi, vì DB chỉ nhận tải ghi"
    - "Tăng gấp 5, từ khoảng 100 lên 500 QPS"
    - "Tăng gấp đôi, vì miss phải đọc DB rồi ghi cache"
  answer: 2
  why: "Tải DB = QPS × (1 − hit rate): 10.000 × 1% = 100 lên 10.000 × 5% = 500. Hit rate giảm vài điểm nghe nhỏ, nhưng phần miss tăng gấp 5."
  wrong:
    - "Tải DB đi theo tỉ lệ miss, không theo hit rate. Miss từ 1% lên 5% là gấp 5, không phải thêm 4%."
    - "Trong cache-aside, mỗi lần miss là một lần đọc DB, nên DB vẫn nhận phần đọc bị miss."
    - "Bước ghi cache đi vào Redis, không tính vào DB. Số lần đọc DB đi từ 100 lên 500 QPS, tức gấp 5."
---

## Trả lời ngắn

Đọc thì hỏi cache trước, không có (miss) thì đọc DB rồi cất vào cache kèm TTL. Ghi thì sửa DB rồi xoá key.

```mermaid
flowchart TD
  R["Request đọc"] --> C{"Có trong cache?"}
  C -->|"hit"| H["Trả ngay"]
  C -->|"miss"| D["Đọc DB"]
  D --> S["SET key kèm TTL"]
  W["Request ghi"] -->|"sửa DB"| X["Xoá key"]
```

**3 ý phải nói:**

1. Ghi thì sửa DB trước, rồi xoá key.
2. DB là nguồn sự thật; Redis chết vẫn chạy.
3. Hit rate giảm ít là DB gánh nhiều hơn hẳn.

## 1. Cache miss đọc DB, lần sau đọc từ Redis

Request đầu tiên hỏi user 42, Redis chưa có nên phải xuống DB, rồi kết quả được cất lại 10 phút. Trong 10 phút đó ai hỏi user 42 cũng được trả từ Redis.

```java
User u = redis.get("user:" + id);
if (u != null) return u;                       // hit
u = userRepo.findById(id).orElse(null);        // miss -> DB
if (u != null) redis.setex("user:" + id, 600, u);
return u;
```

## 2. Hit rate giảm từ 99% xuống 95% làm tải DB gấp năm

Hit rate 95% nghe vẫn cao, nhưng thử tính phần rơi xuống DB. Với 10.000 QPS, hit rate 99% thì DB nhận 100 QPS, còn 95% thì DB nhận 500 QPS, gấp năm lần. Công thức là QPS × (1 − hit rate), và đây là con số nên đặt cảnh báo.

## 3. Ba nguyên nhân làm hit rate thấp

Kiểm lần lượt:

- TTL quá ngắn.
- Key chứa phần đổi liên tục, như timestamp hay tham số thừa trên URL.
- Redis hết bộ nhớ nên key bị đẩy ra trước hạn.

## Câu hỏi nối tiếp

- **Đo hit rate ở đâu?** `keyspace_hits` và `keyspace_misses` trong `INFO stats`, tốt nhất đo theo từng loại key.
- **Sao xoá key thay vì cập nhật khi ghi?** Hai writer cập nhật có thể đảo thứ tự; xoá thì làm lại bao nhiêu lần cũng như nhau.
- **Bẫy:** Hit rate 99% chưa nói được gì về đúng sai. Quên xoá key lúc ghi thì 99% người đọc nhận dữ liệu cũ.
