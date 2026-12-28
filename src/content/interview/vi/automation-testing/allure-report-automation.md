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

Allure biến kết quả test thành báo cáo HTML có từng bước, ảnh lúc fail và lịch sử các lần chạy. Người không viết test cũng xem được cái gì hỏng.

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

## 1. Gắn `@Step` và screenshot

Log chỉ có `NoSuchElementException` thì chưa biết trình duyệt ở màn nào. Gắn bước và ảnh vào test, báo cáo cho thấy nó đăng nhập xong chưa và màn hình lúc hỏng ra sao.

```java
@Step("Đăng nhập bằng {user.email}")
public HomePage loginAs(User user) { ... }

Allure.addAttachment("screenshot", new ByteArrayInputStream(png));
```

Thêm `allure-testng` hoặc `allure-junit5`, và bật AspectJ weaver, thiếu nó thì `@Step` không được ghi. Kết quả nằm ở `allure-results`; muốn vào `target/` thì đặt `allure.results.directory`.

## 2. Giữ `history` để có trend trên CI

Mỗi lần chạy một runner mới nên Allure chỉ biết lần hiện tại. Với Allure 2, làm theo thứ tự:

1. Lấy thư mục `history` từ báo cáo lần trước, chép vào `allure-results`.
2. Chạy `allure generate`.
3. Đăng lên GitHub Pages hoặc lưu artifact, suite fail thì gửi link vào kênh chat.

Có `history` mới thấy test nào hay fail trong hai tuần qua.

## 3. Đặt tên test và thông báo lỗi rõ ràng

Đặt tên theo hành vi, ví dụ "khách chưa đăng nhập không đặt được hàng", và cho thông báo lỗi ghi giá trị mong đợi lẫn thực tế. Tách lỗi sản phẩm khỏi lỗi môi trường, vì người sửa thường khác nhau.

## Câu hỏi nối tiếp

- **Failed và broken khác gì?** Failed là assert sai. Broken là exception khác, thường do locator hoặc môi trường.
- **Suite nhỏ có cần Allure không?** Báo cáo Surefire là đủ. Người ngoài đội test cũng đọc thì Allure mới đáng công.
- **Bẫy:** Dựng báo cáo xong mà không phân người xem thì suite đỏ cả tuần chẳng ai hay.
