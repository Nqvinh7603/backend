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

Bật `@EnableScheduling` rồi đặt `@Scheduled` lên method. `fixedRate` tính từ lúc lần trước bắt đầu, `fixedDelay` tính từ lúc lần trước kết thúc, `cron` chạy theo giờ trên lịch.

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

## 1. `fixedDelay` tính từ lúc kết thúc, `fixedRate` từ lúc bắt đầu

`drainOutbox` bắt đầu lúc 10:00:00 và chạy mất 8 giây. Với `fixedDelay = 10_000`, nó nghỉ đủ 10 giây sau khi xong, nên lần sau bắt đầu lúc 10:00:18. Đổi sang `fixedRate = 10_000` thì lần sau là 10:00:10.

```java
@Scheduled(fixedRate = 60_000)                         // từ lúc lần trước bắt đầu
void pollRates() { }
@Scheduled(fixedDelay = 10_000)                        // job 8 giây → bắt đầu cách nhau 18 giây
void drainOutbox() { }
@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }
```

Xử lý hàng đợi thì chọn `fixedDelay`, vì sau lần chạy lâu vẫn có khoảng nghỉ. Lấy mẫu đều đặn như tỉ giá mỗi phút thì chọn `fixedRate`. Nếu một lần `fixedRate` chạy quá chu kỳ, scheduler mặc định đợi nó xong rồi chạy lần kế ngay.

## 2. Cron của Spring có thêm field giây

Thứ tự là giây, phút, giờ, ngày, tháng, thứ. Đọc `0 0/15 9-17 * * MON-FRI` từ trái sang: giây 0, mỗi 15 phút, trong các giờ 9 tới 17, từ thứ Hai tới thứ Sáu. Lần đầu trong ngày là 9:00, lần cuối là 17:45.

Dùng cron khi công việc gắn với giờ thật, như gửi báo cáo lúc 2 giờ sáng.

## 3. Đặt `zone` vì server thường chạy giờ UTC

Không có `zone`, Spring lấy múi giờ của máy chạy app. Trên server UTC, `0 0 2 * * *` chạy lúc 9 giờ sáng ở Việt Nam, giữa giờ làm việc. Máy dev đặt giờ Việt Nam nên chạy thử không thấy lỗi.

## Câu hỏi nối tiếp

- **Thứ trong tuần ghi số được không?** Được, nhưng nên ghi `MON`, `SUN`: số 1 là thứ Hai với Spring và Chủ nhật với Quartz.
- **Chạy hai instance thì sao?** Mỗi instance đều chạy job; cần khoá chung như ShedLock.
- **Bẫy:** Chép nguyên một dòng `0 2 * * *` từ crontab Linux thì thiếu field giây. Spring từ chối biểu thức và app không khởi động được.
