---
title: "Bạn ước lượng một tính năng mới như thế nào, nhất là khi có nhiều điều chưa biết?"
level: mid
access: pro
order: 510
subtopic: estimation
tags: [estimation, planning]
posts: [uoc-luong-va-chia-viec]
related: [deadline-pressure-estimate-communication, onboarding-new-developer]
quiz:
  question: "Tính năng có phần tích hợp API bên thứ ba bạn chưa từng dùng. Cách ước lượng page khuyên là gì?"
  options:
    - "Ước lượng gộp một con số rồi cộng thêm 20% buffer"
    - "Chia theo tầng DB, service, UI rồi cộng các phần lại"
    - "Spike có timebox cho phần chưa biết, rồi báo khoảng kèm giả định"
    - "Chưa ước lượng, cứ làm rồi báo khi xong"
  answer: 2
  why: "Ẩn số thì làm spike có timebox trước, rồi báo một khoảng kèm giả định và rủi ro. Chia theo tầng kỹ thuật không phải lát dọc giao được giá trị, và không làm ẩn số biến mất."
---

## Trả lời ngắn

Chia tính năng thành **lát dọc** nhỏ, **ước lượng ba điểm** cho từng lát, tách điều chưa biết thành **spike có timebox**, rồi báo **một khoảng kèm giả định và rủi ro**, không phải một con số.

```mermaid
flowchart TD
  S["Làm rõ phạm vi"] --> V["Chia lát dọc"]
  V --> U{"Còn ẩn số lớn?"}
  U -->|"Có"| K["Spike 1–2 ngày"]
  K --> V
  U -->|"Không"| E["Ba điểm O, M, P + việc ẩn"]
  E --> B["Báo khoảng: 6–9 ngày"]
```

**3 ý phải nói:**

1. Chia **lát dọc** giao được giá trị, không chia theo tầng DB, service, UI.
2. **Ước lượng ba điểm** (PERT = (O + 4M + P) / 6), cộng **việc ẩn**: review, test, migration, deploy.
3. Ẩn số thì **spike có timebox** trước; báo **khoảng kèm giả định, rủi ro**, cập nhật khi biết thêm.

## 1. Quy trình ước lượng gồm những bước nào?

1. **Làm rõ phạm vi**: tiêu chí chấp nhận, cái gì không làm.
2. **Chia lát dọc**: "API tạo đơn tối giản" → "thêm thanh toán" → "thêm thông báo". Không chia theo tầng (DB, service, UI) vì không lát nào giao được.
3. **Ước lượng ba điểm**: lạc quan (O), khả năng cao nhất (M), bi quan (P).
4. **Cộng việc ẩn**: review, test, migration, deploy, tài liệu, on-call.
5. **Báo khoảng**: "6–9 ngày, giả định API đối tác ổn định; rủi ro lớn nhất là phần đối soát."

```text
PERT = (O + 4M + P) / 6     // ví dụ O=3, M=5, P=13 → 6 ngày
```

## 2. Spike là gì?

- Một việc có **câu hỏi cụ thể** và **timebox** 1–2 ngày: "Thư viện X có ký PDF theo chuẩn Y không?"
- Đầu ra là **câu trả lời và ước lượng mới**, không phải code production.

## 3. Story point hay ngày công?

| | Story point | Ngày công |
|---|---|---|
| Đo gì | Độ lớn tương đối | Thời gian |
| Dùng với ai | Trong team, so việc với nhau | Stakeholder |
| Dự báo | Bằng velocity | Trực tiếp |

Mình dùng point trong team, rồi đổi sang **khoảng ngày** dựa trên velocity thực tế khi nói với bên ngoài.

## 4. Câu trả lời mẫu

> "Mình chưa thể cho con số đáng tin với phần tích hợp ngân hàng. Cho mình hai ngày spike, sau đó mình báo lại một khoảng hẹp hơn."

## Câu hỏi nối tiếp

- **Ước lượng có phải cam kết không?** Là cam kết về **mức độ không chắc chắn**, và phải cập nhật khi biết thêm.
- **Cộng PERT của nhiều việc có đúng không?** Thường quá lạc quan (xem mục gập).
- **Bẫy:** "Đệm thêm 30% cho an toàn." Đệm cảm tính không nói được rủi ro nằm ở đâu; tách rủi ro ra rõ ràng tốt hơn.

::::deep[Hạn chế của PERT khi cộng nhiều việc]
Cộng các ước lượng "khả năng cao nhất" ra con số quá lạc quan vì phân phối thời gian **lệch phải**: việc chậm thì chậm nhiều, việc nhanh thì nhanh ít. Các việc cũng không độc lập (cùng phụ thuộc một API), nên rủi ro dồn lại chứ không triệt tiêu nhau. Nên báo theo phân vị (ví dụ 85%), hoặc dự báo bằng dữ liệu lịch sử: cycle time và mô phỏng Monte Carlo trên throughput của team.
::::
