---
title: "Lập lịch job trong Spring bằng @Scheduled thế nào? cron, fixedRate và fixedDelay khác nhau ra sao?"
level: junior
access: free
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
---

## Trả lời ngắn

Bật **`@EnableScheduling`** rồi đánh **`@Scheduled`** lên method. **`fixedRate`** tính từ lúc lần trước **bắt đầu**, **`fixedDelay`** từ lúc lần trước **kết thúc**, **`cron`** chạy theo giờ lịch.

```mermaid
flowchart TD
  S["Lần 1 bắt đầu lúc 0s<br/>chạy mất 3s"] -->|"fixedRate = 5s"| R["Lần 2 lúc 5s"]
  S -->|"fixedDelay = 5s"| D["Lần 2 lúc 8s"]
  S -->|"cron 0 0 2 * * *"| C["Đúng 2 giờ sáng"]
```

**3 ý phải nói:**

1. **`fixedRate`**: từ lúc bắt đầu; **`fixedDelay`**: từ lúc kết thúc, các lần không chồng nhau; **`cron`**: theo lịch thật.
2. Cron Spring có **6 field**, thêm **giây** ở đầu so với cron Unix 5 field.
3. Luôn đặt **`zone`**, và dùng **tên thứ** (`MON-FRI`) thay vì số.

## 1. Ba kiểu viết thế nào?

```java
@Scheduled(fixedRate = 60_000)                          // mỗi phút, tính từ lúc bắt đầu lần trước
void pollRates() { }

@Scheduled(fixedDelay = 5_000, initialDelay = 10_000)   // nghỉ 5s sau khi xong
void drainOutbox() { }

@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }                                // 9:00, 9:15, ..., 17:45
```

## 2. Đọc biểu thức cron ra sao?

Sáu field: `giây phút giờ ngày-trong-tháng tháng thứ-trong-tuần`.

`0 0/15 9-17 * * MON-FRI`: giây 0, mỗi 15 phút từ phút 0, giờ 9 đến 17, thứ Hai tới thứ Sáu. Lần cuối là **17:45**, vì giờ 17 vẫn khớp.

Ký tự đặc biệt: `L` (ngày cuối tháng), `#` (`MON#1` là thứ Hai đầu tiên), macro `@daily`, `@hourly`.

## 3. Chọn loại nào?

| Loại | Hợp với |
|---|---|
| `fixedDelay` | Xử lý hàng đợi, không muốn các lần chồng nhau |
| `fixedRate` | Lấy mẫu đều đặn |
| `cron` | Nghiệp vụ gắn giờ thật (2 giờ sáng, cuối tháng) |

Đưa biểu thức ra property: `@Scheduled(cron = "${jobs.cleanup.cron}")`.

## 4. Bẫy thứ trong tuần?

- **Spring**: 0–7, 0 và 7 là Chủ nhật, nên `1` là thứ Hai.
- **Quartz**: 1–7, `1` là Chủ nhật.

Dùng tên (`MON`, `SUN`) để khỏi nhầm.

## Câu hỏi nối tiếp

- **`fixedRate` mà job chạy lâu hơn chu kỳ?** Mặc định không chạy chồng; lần sau chạy ngay khi lần trước xong.
- **Vì sao phải đặt `zone`?** Server hay container thường chạy UTC; không đặt thì job 2 giờ sáng thành 9 giờ sáng giờ Việt Nam.
- **Viết khoảng thời gian dễ đọc hơn?** `fixedDelayString = "PT5S"` (định dạng `Duration`).
- **Bẫy:** "Copy cron từ crontab Linux là chạy." Thiếu field giây nên Spring báo lỗi hoặc hiểu sai.
