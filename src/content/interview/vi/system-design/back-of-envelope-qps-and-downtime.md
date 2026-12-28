---
title: "1 triệu request mỗi ngày là bao nhiêu QPS, và 99,99% availability được chết bao lâu?"
level: junior
access: pro
order: 310
subtopic: estimation
tags: [estimation, availability]
posts: [uoc-luong-back-of-the-envelope]
related: [littles-law-capacity-estimation, estimation-to-design-decisions, design-url-shortener]
quiz:
  question: "Hệ thống nhận 5 triệu request mỗi ngày. QPS trung bình khoảng bao nhiêu?"
  options:
    - "Khoảng 5.000 QPS"
    - "Khoảng 500 QPS"
    - "Khoảng 60 QPS"
    - "Khoảng 5 QPS"
  answer: 2
  why: "Một ngày ≈ 86.400 ≈ 10⁵ giây, nên 5 × 10⁶ / 10⁵ ≈ 50, chính xác hơn là ~58 QPS. Ra 500 hay 5.000 là nhầm bậc độ lớn khi chia sai số giây trong ngày."
  wrong:
    - "5.000 QPS tương đương khoảng 430 triệu request mỗi ngày, gấp hơn 80 lần con số đề cho."
    - "500 QPS tương đương khoảng 43 triệu request mỗi ngày, lệch gần một bậc độ lớn."
    - "5 QPS chỉ được khoảng 430 nghìn request mỗi ngày, thiếu hơn 10 lần."
---

## Trả lời ngắn

Một ngày có 86.400 giây (khoảng 10⁵), nên 1 triệu request/ngày khoảng 12 QPS trung bình, đỉnh khoảng 50 QPS. Availability 99,99% cho phép ngừng khoảng 52 phút mỗi năm, 4,3 phút mỗi tháng.

```mermaid
flowchart TD
  A["1 triệu request/ngày"] -->|"÷ 10⁵ giây"| B["≈ 12 QPS trung bình"]
  B -->|"× 2–10 lúc đỉnh"| C["~50 QPS để thiết kế"]
  D["99,99% availability"] -->|"0,01% × 525.600 phút"| E["≈ 52 phút/năm"]
```

**3 ý phải nói:**

1. X triệu/ngày ≈ 12·X QPS.
2. Thiết kế cho đỉnh, gấp 2–10 lần.
3. Cần bậc độ lớn, không cần chính xác.

## 1. Đổi request mỗi ngày ra QPS trung bình và QPS đỉnh

Lấy 1.000.000 chia cho 86.400 giây được 11,6, làm tròn thành 12 QPS (số request mỗi giây). Nhớ số này rồi nhân lên:

```text
X triệu/ngày ≈ 12·X QPS
5 triệu/ngày ≈ 5 × 10⁶ / 10⁵ ≈ 50, chính xác ~58 QPS
```

Đó mới là trung bình cả ngày, tính cả lúc nửa đêm ít người dùng. Giờ cao điểm thường gấp 2–10 lần, nên với 1 triệu request/ngày ta thiết kế cho khoảng 50 QPS và nói rõ mình đang nhân hệ số 4.

## 2. Bảng đổi availability ra thời gian downtime

| Availability | Downtime/năm | Downtime/tháng |
|---|---|---|
| 99% | 3,65 ngày | ~7,2 giờ |
| 99,9% | 8,76 giờ | ~43 phút |
| 99,99% | 52,6 phút | ~4,3 phút |

Thêm một số 9 thì thời gian được phép ngừng giảm 10 lần. Với 4,3 phút mỗi tháng, chờ người trực đọc cảnh báo rồi xử lý bằng tay thường không kịp, nên hệ thống phải tự chuyển sang bản dự phòng.

## 3. Availability của các thành phần nối tiếp thì nhân với nhau

Request phải qua load balancer, app và database, mỗi thứ 99,9%, thì cả chuỗi còn 0,999³ ≈ 99,7%. Ngược lại, hai bản chạy song song, mỗi bản 99%, chỉ ngừng khi cả hai cùng hỏng: 1 − 0,01² = 99,99%. Phép tính sau chỉ đúng khi hai bản hỏng độc lập; đặt chung một rack thì mất điện là mất cả hai.

## Câu hỏi nối tiếp

- **Phụ thuộc 5 service 99,9% thì còn bao nhiêu?** Khoảng 99,5%, vì 0,999⁵ ≈ 0,995.
- **Con số nào nên thuộc?** Redis khoảng 100.000 lệnh/s mỗi node, app server khoảng vài nghìn QPS.
- **Bẫy:** Mất năm phút tính ra đúng 57,87 QPS không giúp gì cho thiết kế. Người hỏi muốn biết bạn cần 1 hay 100 server.
