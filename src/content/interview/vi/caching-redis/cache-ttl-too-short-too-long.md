---
title: "TTL trong cache là gì? Đặt TTL quá ngắn hoặc quá dài gây ra vấn đề gì, và chọn TTL thế nào?"
level: junior
access: pro
order: 130
subtopic: cache-basics
tags: [cache, ttl, stale-data, stampede]
posts: [cache-aside-va-invalidation, su-co-cache-avalanche-breakdown-penetration]
related: [redis-ttl-expiration-eviction, cache-avalanche-breakdown, cache-invalidation-delete-vs-update, cache-aside-pattern]
quiz:
  question: "Đội đặt TTL 24 giờ cho giá sản phẩm và ghi DB thì xoá key. Một lần xoá thất bại. Hậu quả là gì?"
  options:
    - "Không sao, Redis tự phát hiện DB đổi và cập nhật key"
    - "Redis báo lỗi khi đọc key đã cũ hơn DB"
    - "DB quá tải vì TTL dài làm miss nhiều hơn"
    - "Giá cũ có thể hiển thị tới 24 giờ, đến khi TTL hết hạn"
  answer: 3
  why: "TTL là lưới an toàn khi xoá chủ động thất bại; TTL càng dài thì dữ liệu cũ sống càng lâu. TTL dài không làm miss tăng, DB gánh tải là cái hại của TTL quá ngắn."
---

## Trả lời ngắn

**TTL** là **thời gian sống tối đa** của một entry. **Quá ngắn**: hit rate thấp, DB gánh tải như không có cache; **quá dài**: **dữ liệu cũ** sống lâu khi xoá lỡ thất bại. Chọn theo **mức cũ chấp nhận được** của nghiệp vụ và **thêm jitter**.

```mermaid
flowchart TD
  Q["Cũ bao lâu thì chấp nhận?"] --> T["TTL gốc, ví dụ 10 phút"]
  T --> J["Cộng jitter ± 10%"]
  J --> W["Ghi DB thì xoá key"]
  W -->|"xoá lỡ thất bại"| S["TTL dọn bản cũ"]
```

**3 ý phải nói:**

1. TTL là **lưới an toàn**, không phải cơ chế cập nhật chính: **xoá chủ động khi ghi**, TTL chặn trường hợp xoá thất bại.
2. Ngắn quá: DB gánh tải, dễ **stampede**; dài quá: **dữ liệu cũ**, đầy bộ nhớ vì key không ai đọc.
3. Luôn **jitter** để tránh avalanche; key nóng thì **refresh sớm** ở nền để không bao giờ "trống".

## 1. Quá ngắn và quá dài hỏng gì?

| | TTL quá ngắn | TTL quá dài |
|---|---|---|
| Hit rate | Thấp | Cao |
| Tải DB | Gần như không giảm | Thấp |
| Dữ liệu cũ | Ít | Cũ lâu khi xoá key thất bại |
| Bộ nhớ | Ít | Đầy key "nguội", eviction đẩy key nóng ra |
| Sự cố điển hình | Stampede khi key nóng hết hạn | Khách thấy giá cũ cả ngày |

## 2. Chọn con số thế nào?

1. **Hỏi nghiệp vụ**: dữ liệu cũ bao lâu là chấp nhận được? Danh mục sản phẩm vài phút, cấu hình vài chục giây, số dư tài khoản **không cache**.
2. **Xoá chủ động khi ghi** (cache-aside: ghi DB rồi xoá key); TTL chỉ để chặn trường hợp xoá thất bại.
3. **So với tần suất đọc**: key được đọc 1 lần/giờ mà TTL 5 phút thì hit rate gần 0, cache vô ích.
4. **Đo**: hit rate theo loại key, số lần nạp lại mỗi giây, tỉ lệ dữ liệu lệch khi so mẫu với DB.

## 3. Jitter và refresh sớm giải quyết gì?

```java
Duration ttl = Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)); // 9–11 phút
redis.opsForValue().set(key, value, ttl);
```

- **Jitter**: key nạp cùng lúc (sau deploy, warm-up) không hết hạn cùng lúc → tránh **avalanche**.
- **Refresh sớm** (refresh-ahead): còn ít thời gian thì **một** request nạp lại ở nền, các request khác vẫn đọc bản cũ → key nóng không bao giờ "trống".
- **Soft TTL + hard TTL**: quá soft TTL thì phục vụ bản cũ và nạp lại nền; quá hard TTL mới bắt buộc đọc nguồn. Khi DB lỗi vẫn còn bản cũ để trả.

## Câu hỏi nối tiếp

- **Không đặt TTL được không?** Chỉ khi invalidation tuyệt đối tin cậy (CDC) và có `maxmemory` + eviction; thực tế vẫn nên có TTL dài.
- **Sliding TTL (gia hạn mỗi lần đọc) dùng khi nào?** Session, giỏ hàng: giữ thứ đang dùng; không hợp dữ liệu cần làm tươi, vì key nóng sẽ không bao giờ hết hạn.
- **Bẫy:** "TTL ngắn thì dữ liệu luôn mới." Vẫn cũ tới hết TTL; muốn đúng ngay sau khi ghi thì phải xoá key chủ động.

::::deep[Refresh sớm theo xác suất (XFetch) không cần lock]
Thay vì đợi hết hạn, mỗi request tự quyết định có nạp lại sớm hay không, xác suất tăng dần khi gần hết hạn:

```java
// delta: thời gian nạp lần trước (ms); beta ~ 1.0; expiryAt: thời điểm hết hạn (ms)
boolean refreshEarly = System.currentTimeMillis()
        - delta * beta * Math.log(ThreadLocalRandom.current().nextDouble()) >= expiryAt;
```

`log(random)` âm nên vế trái cộng thêm một khoảng ngẫu nhiên tỉ lệ với thời gian nạp: key nạp lâu được làm mới sớm hơn. Trên hàng nghìn request, thường chỉ một vài request nạp lại trước hạn, không ai thấy cache trống. Lưu `delta` và `expiryAt` cùng giá trị trong cache.
::::
