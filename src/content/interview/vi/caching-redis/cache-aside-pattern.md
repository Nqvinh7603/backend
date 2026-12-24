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
  question: "Một service nhận 10.000 QPS đọc qua cache-aside. Hit rate tụt từ 99% xuống 95%. Tải đọc dồn xuống DB thay đổi thế nào?"
  options:
    - "Tăng khoảng 4%, vì hit rate chỉ giảm 4 điểm"
    - "Không đổi, vì DB chỉ gánh tải ghi"
    - "Tăng gấp 5, từ khoảng 100 lên 500 QPS"
    - "Tăng gấp đôi, vì miss phải đọc DB rồi ghi cache"
  answer: 2
  why: "Tải DB = QPS × (1 − hit rate): 10.000 × 1% = 100 lên 10.000 × 5% = 500. Hit rate giảm vài điểm nghe nhỏ, nhưng phần miss tăng gấp 5."
  wrong:
    - "Tải DB đi theo tỉ lệ miss, không theo hit rate. Miss từ 1% lên 5% là gấp 5, không phải thêm 4%."
    - "Trong cache-aside, mỗi lần miss là một lần đọc DB, nên DB vẫn gánh phần đọc bị miss."
    - "Bước ghi cache đi vào Redis, không tính vào DB. Số lần đọc DB đi từ 100 lên 500 QPS, tức gấp 5."
---

## Trả lời ngắn

**Cache-aside**: đọc hỏi cache trước, **miss** thì đọc DB rồi lưu vào cache kèm TTL; ghi thì sửa DB rồi **xoá key**.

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

## 1. Luồng đọc viết thế nào?

Giống tủ lạnh và chợ: có sẵn trong tủ thì lấy ngay (hit), hết thì ra chợ mua (DB) rồi cất vào tủ.

```java
User u = redis.get("user:" + id);
if (u != null) return u;                       // hit
u = userRepo.findById(id).orElse(null);        // miss -> DB
if (u != null) redis.setex("user:" + id, 600, u);
return u;
```

## 2. Vì sao vài phần trăm hit rate lại quan trọng?

**Tải xuống DB = QPS × (1 − hit rate).**

| Hit rate | DB nhận (10.000 QPS) |
|---|---|
| 99% | 100 QPS |
| 95% | 500 QPS (gấp 5) |

## 3. Hit rate thấp do đâu?

- TTL quá ngắn.
- Key chứa phần thay đổi liên tục (timestamp, tham số thừa).
- Bộ nhớ nhỏ, key bị đẩy ra liên tục.

## Câu hỏi nối tiếp

- **Đo hit rate ở đâu?** `keyspace_hits`/`keyspace_misses` trong `INFO stats`, tốt nhất đo theo từng loại key.
- **Sao xoá key thay vì cập nhật khi ghi?** Hai writer cập nhật có thể đảo thứ tự; xoá thì làm lại bao nhiêu lần cũng như nhau.
- **Bẫy:** "Hit rate cao là đủ." Xoá cache sai thì vẫn trả dữ liệu sai; đúng quan trọng hơn nhanh.
