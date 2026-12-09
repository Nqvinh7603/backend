# Kiểm tra và lấy lock là hai lệnh tách rời

`tryAcquire` chạy `GET`, thấy key trống mới chạy `SET`. Giữa hai lệnh, replica khác chạy đúng hai lệnh đó. Lúc 02:05:00 cron bắn trên cả 3 pod cùng lúc: cả ba đọc `lock:payout:41` ra `null`, cả ba `SET` token của mình và trả `true`, merchant 41 được trả tiền ba lần. Lịch cron làm race này thành chuyện thường gặp chứ không hiếm.

Sửa: lấy lock bằng một lệnh nguyên tử `SET key token NX PX <lease>`, trong Spring Data Redis là `setIfAbsent(key, token, lease)`. Kết quả `false` (hay `null`) nghĩa là người khác đang giữ.
