---
title: "Lập lịch job trong Spring bằng @Scheduled thế nào? cron, fixedRate và fixedDelay khác nhau ra sao?"
level: junior
access: pro
order: 510
subtopic: jobs-ops
tags: [scheduling, cron, scheduled]
posts: [cron-job]
related: [spring-scheduled-pitfalls-thread-pool, distributed-scheduled-jobs-quartz-shedlock]
quiz:
  question: "Job mất 8 giây mỗi lần, đặt `@Scheduled(fixedDelay = 10000)`. Hai lần bắt đầu liên tiếp cách nhau bao lâu?"
  options:
    - "10 giây, vì tính từ lúc lần trước bắt đầu"
    - "2 giây, phần còn lại của chu kỳ 10 giây"
    - "8 giây, chạy lại ngay khi lần trước xong"
    - "18 giây: chờ 10 giây sau khi lần trước kết thúc"
  answer: 3
  why: "`fixedDelay` tính từ lúc lần trước kết thúc nên 8 + 10 = 18 giây. 10 giây là hành vi của `fixedRate`, tính từ lúc lần trước bắt đầu."
  wrong:
    - "Tính từ lúc lần trước bắt đầu là `fixedRate`. `fixedDelay` tính từ lúc lần trước kết thúc."
    - "2 giây là khoảng nghỉ nếu dùng `fixedRate` 10 giây. Với `fixedDelay`, khoảng nghỉ luôn đủ 10 giây."
    - "Job không chạy lại ngay khi xong: `fixedDelay` bắt nó nghỉ đủ 10 giây rồi mới chạy lần sau."
---

## Trả lời ngắn

Bật **`@EnableScheduling`** rồi đánh **`@Scheduled`** lên method. **`fixedRate`** tính từ lúc lần trước **bắt đầu**, **`fixedDelay`** tính từ lúc lần trước **kết thúc**, **`cron`** chạy theo giờ lịch.

```mermaid
flowchart TD
  S["Lần 1 bắt đầu lúc 0s<br/>chạy mất 3s"] -->|"fixedRate = 5s"| R["Lần 2 lúc 5s"]
  S -->|"fixedDelay = 5s"| D["Lần 2 lúc 8s"]
  S -->|"cron 0 0 2 * * *"| C["Đúng 2 giờ sáng"]
```




**3 ý phải nói:**

1. `fixedDelay` tính từ lúc lần trước xong.
2. Cron Spring có 6 field, thêm giây.
3. Luôn đặt `zone`.

## 1. Ba kiểu viết thế nào?

Giống lịch tưới cây: cứ đúng 7 giờ sáng (cron), mỗi 2 tiếng kể từ lần tưới trước bắt đầu (fixedRate), hay tưới xong nghỉ 2 tiếng rồi tưới tiếp (fixedDelay).

```java
@Scheduled(fixedRate = 60_000)                         // từ lúc lần trước bắt đầu
void pollRates() { }
@Scheduled(fixedDelay = 10_000)                        // job 8 giây → bắt đầu cách nhau 18 giây
void drainOutbox() { }
@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }
```

## 2. Đọc biểu thức cron ra sao?

Sáu field: `giây phút giờ ngày tháng thứ`. `0 0/15 9-17 * * MON-FRI` là mỗi 15 phút từ 9:00 tới 17:45, thứ Hai tới thứ Sáu.

## 3. Chọn loại nào?

| Loại | Hợp với |
|---|---|
| `fixedDelay` | Xử lý hàng đợi, không muốn chạy chồng |
| `fixedRate` | Lấy mẫu đều đặn |
| `cron` | Gắn giờ thật (2 giờ sáng, cuối tháng) |

## Câu hỏi nối tiếp

- **Vì sao phải đặt `zone`?** Server thường chạy UTC; không đặt thì job 2 giờ sáng thành 9 giờ sáng giờ Việt Nam.
- **Thứ trong tuần ghi số được không?** Nên ghi tên (`MON`, `SUN`) để khỏi nhầm giữa Spring và Quartz.
- **Bẫy:** "Copy cron từ crontab Linux là chạy." Thiếu field giây nên Spring từ chối và app lỗi ngay lúc khởi động.
