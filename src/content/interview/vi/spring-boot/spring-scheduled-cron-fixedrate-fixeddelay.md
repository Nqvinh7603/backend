---
title: "Lập lịch job trong Spring bằng @Scheduled thế nào? cron, fixedRate và fixedDelay khác nhau ra sao?"
level: junior
access: free
order: 230
tags: [scheduling, cron, scheduled]
posts: [cron-job]
related: [spring-scheduled-pitfalls-thread-pool, distributed-scheduled-jobs-quartz-shedlock]
---

## Trả lời ngắn

Cron job là tác vụ chạy định kỳ theo lịch: gửi email nhắc, đối soát giao dịch cuối ngày, xoá dữ liệu cũ, đồng bộ tỉ giá. Trong Spring, bật `@EnableScheduling` rồi đánh `@Scheduled` lên method. `fixedRate` tính từ lúc bắt đầu lần chạy trước (chạy đều nhịp), `fixedDelay` tính từ lúc lần trước kết thúc (luôn có khoảng nghỉ), còn `cron` chạy theo thời điểm lịch cụ thể. Cron của Spring có 6 field, có thêm giây ở đầu so với cron Unix 5 field.

## Giải thích sâu

```java
@Scheduled(fixedRate = 60_000)        // mỗi phút kể từ lúc bắt đầu lần trước
void pollRates() { }

@Scheduled(fixedDelay = 5_000, initialDelay = 10_000)  // nghỉ 5s sau khi xong
void drainOutbox() { }

@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }
```

Sáu field theo thứ tự: `giây phút giờ ngày-trong-tháng tháng thứ-trong-tuần`. Biểu thức `0 0/15 9-17 * * MON-FRI` nghĩa là giây 0, mỗi 15 phút bắt đầu từ phút 0, trong các giờ 9 đến 17, thứ Hai tới thứ Sáu: chạy lúc 9:00, 9:15, ..., 17:45 (lần cuối là 17:45 vì giờ 17 vẫn khớp).

Bẫy về thứ trong tuần: Spring chấp nhận 0–7, trong đó 0 và 7 là Chủ nhật, nên `1` là thứ Hai; Quartz lại dùng 1–7 với `1` là Chủ nhật. Dùng tên (`MON`, `SUN`) để tránh nhầm. Spring cũng hỗ trợ macro `@daily`, `@hourly` và ký tự `L` (ngày cuối tháng), `#` (ví dụ `MON#1` là thứ Hai đầu tiên).

Chọn loại nào: `fixedDelay` cho việc xử lý hàng đợi, không muốn chồng lần; `fixedRate` cho việc lấy mẫu đều đặn; `cron` cho nghiệp vụ gắn với giờ thật (2 giờ sáng, cuối tháng). Nên đưa biểu thức ra property: `@Scheduled(cron = "${jobs.cleanup.cron}")`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: với `fixedRate`, nếu job chạy lâu hơn chu kỳ thì sao? Mặc định không chạy chồng; lần sau chạy ngay khi lần trước xong.
- Luôn đặt `zone` cho cron để không phụ thuộc timezone của server/container (thường là UTC).
- Ý ghi điểm: dùng `Duration` dạng chuỗi `fixedDelayString = "PT5S"` cho dễ đọc.
- **Hiểu lầm thường gặp:** "copy biểu thức cron từ crontab Linux là chạy". Thiếu field giây nên Spring báo lỗi hoặc hiểu sai.
