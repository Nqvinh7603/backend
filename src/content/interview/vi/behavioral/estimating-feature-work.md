---
title: "Bạn ước lượng một tính năng mới như thế nào, nhất là khi có nhiều điều chưa biết?"
level: mid
access: pro
order: 80
tags: [estimation, planning]
posts: [uoc-luong-va-chia-viec]
related: [deadline-pressure-estimate-communication, onboarding-new-developer]
---

## Trả lời ngắn

Mình chia tính năng thành các lát dọc nhỏ (mỗi lát giao được giá trị, vài ngày công), ước lượng ba điểm cho từng lát, tách điều chưa biết ra thành spike có timebox, rồi báo một khoảng kèm giả định và rủi ro chứ không phải một con số. Việc có quá nhiều điều chưa biết thì không ước lượng ngay; ước lượng spike trước để biến điều chưa biết thành đã biết.

## Giải thích sâu

### Quy trình
1. Làm rõ phạm vi: tiêu chí chấp nhận, cái gì không làm.
2. Chia lát dọc: "API tạo đơn tối giản" → "thêm thanh toán" → "thêm thông báo". Tránh chia theo tầng (DB, service, UI) vì không lát nào giao được.
3. Ước lượng ba điểm: lạc quan, khả năng cao nhất, bi quan. PERT: `(O + 4M + P) / 6`.
4. Cộng việc ẩn: review, test, migration, deploy, tài liệu, on-call.
5. Báo khoảng: "6–9 ngày, với giả định API đối tác ổn định; rủi ro lớn nhất là phần đối soát".

### Spike
Spike có câu hỏi cụ thể và timebox (1–2 ngày): "Thư viện X có hỗ trợ ký PDF theo chuẩn Y không?". Đầu ra là câu trả lời và ước lượng mới, không phải code production.

### Story point hay ngày công
Story point đo độ lớn tương đối, team dự báo bằng velocity; ngày công là ngôn ngữ stakeholder hiểu. Mình dùng point trong team để so sánh việc với nhau, và chuyển thành khoảng ngày khi nói với bên ngoài dựa trên velocity thực tế.

### Hạn chế của PERT khi cộng nhiều việc
Cộng các ước lượng "khả năng cao nhất" ra con số quá lạc quan vì phân phối thời gian bị lệch phải: việc chậm thì chậm nhiều, việc nhanh thì nhanh ít. Các việc cũng không độc lập (cùng phụ thuộc một API). Nên báo theo phân vị (ví dụ 85%), hoặc dùng dữ liệu lịch sử (cycle time, mô phỏng Monte Carlo).

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu mẫu: "Mình chưa thể cho con số đáng tin với phần tích hợp ngân hàng. Cho mình hai ngày spike, sau đó mình báo lại khoảng hẹp hơn."
- Ý ghi điểm: ước lượng là cam kết về mức độ không chắc chắn, và cần cập nhật khi biết thêm.
- **Hiểu lầm thường gặp:** đệm thêm 30% cho an toàn. Đệm cảm tính không nói được rủi ro nằm ở đâu; tách rủi ro ra rõ ràng tốt hơn.
