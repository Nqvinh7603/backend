---
title: "Allure Report dùng để làm gì trong automation test? Báo cáo tốt cần có gì?"
level: mid
access: pro
order: 530
subtopic: flaky-ci
tags: [allure, reporting, testng, junit5, ci]
related: [selenium-headless-ci-github-actions, maintainable-automation-framework-design]
quiz:
  question: "Đội muốn thấy test nào hay fail nhất trong 2 tuần qua trên báo cáo Allure. Cần làm gì?"
  options:
    - "Thêm @Severity(CRITICAL) cho mọi test"
    - "Chụp screenshot cho cả test xanh"
    - "Đổi sang chạy test tuần tự"
    - "Giữ thư mục history của lần chạy trước khi sinh báo cáo mới"
  answer: 3
  why: "Allure tính trend và test hay đổi trạng thái từ thư mục history. Trên CI phải chép history của báo cáo cũ vào allure-results trước khi generate, nếu không mỗi báo cáo chỉ biết lần chạy hiện tại."
  wrong:
    - "`@Severity` chỉ gắn nhãn mức nghiêm trọng cho test, không lưu kết quả của các lần chạy trước."
    - "Screenshot là bằng chứng của một lần chạy. Muốn thấy xu hướng 2 tuần thì cần kết quả của các lần chạy cũ."
    - "Chạy tuần tự hay song song không đổi dữ liệu báo cáo có: thiếu history thì vẫn chỉ thấy lần chạy hiện tại."
---

## Trả lời ngắn

**Allure** biến kết quả test thành báo cáo HTML: từng **bước**, **ảnh** khi fail, **lịch sử** các lần chạy. Người không viết test cũng hiểu cái gì hỏng.

| Thành phần | Dùng để |
|---|---|
| `@Step` | ghi từng bước nghiệp vụ |
| Attachment | screenshot, HTML, log |
| `@Feature`, `@Severity` | nhóm và mức quan trọng |
| History | trend, test flaky |

**3 ý phải nói:**

1. Bước đọc như kịch bản nghiệp vụ.
2. Test fail phải có ảnh và log đính kèm.
3. Giữ history để thấy flaky.

## 1. Gắn vào test

Như hộp đen máy bay: ghi lại từng bước để điều tra sau.

```java
@Step("Đăng nhập bằng {user.email}")
public HomePage loginAs(User user) { ... }

Allure.addAttachment("screenshot", new ByteArrayInputStream(png));
```

Thêm `allure-testng` hoặc `allure-junit5`; kết quả ghi vào `target/allure-results`.

## 2. Trên CI

- Sinh báo cáo bằng `allure generate`, đăng lên GitHub Pages hoặc lưu artifact.
- Chép `history` của lần trước vào `allure-results` để có trend.
- Gửi link báo cáo vào kênh chat khi suite ban đêm fail.

## 3. Báo cáo tốt

Tên test nói hành vi ("khách không đăng nhập không đặt được hàng"), lỗi nói kỳ vọng và thực tế, và tách **lỗi sản phẩm** khỏi **lỗi môi trường**.

## Câu hỏi nối tiếp

- **Phân biệt fail và broken?** Allure: failed là assert sai, broken là exception khác (môi trường, locator).
- **Có cần Allure không?** Suite nhỏ thì báo cáo Surefire là đủ; nhiều người đọc thì Allure đáng công.
- **Bẫy:** báo cáo đẹp mà không ai đọc. Gắn báo cáo vào quy trình: fail ban đêm thì có người nhận xử lý.
