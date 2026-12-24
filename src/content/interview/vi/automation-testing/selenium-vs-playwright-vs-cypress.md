---
title: "Selenium, Playwright hay Cypress: chọn công cụ nào cho dự án mới, và khi nào giữ Selenium?"
level: senior
access: pro_only
order: 650
subtopic: strategy
tags: [selenium, playwright, cypress, tool-selection]
related: [selenium-webdriver-architecture-w3c, maintainable-automation-framework-design]
quiz:
  question: "Team Java có 800 test Selenium ổn định, cần thêm test Safari trên iPhone thật. Hướng hợp lý nhất?"
  options:
    - "Giữ Selenium, chạy thêm trên Grid hoặc dịch vụ có Safari thật"
    - "Viết lại toàn bộ bằng Cypress"
    - "Chuyển hết sang Playwright vì có WebKit"
    - "Bỏ Safari khỏi phạm vi test"
  answer: 0
  why: "Bộ test lớn đang ổn định là tài sản; viết lại tốn nhiều tháng. Selenium theo chuẩn W3C chạy được Safari thật qua safaridriver hoặc dịch vụ cloud. WebKit của Playwright là bản build riêng, không phải Safari trên iPhone."
  wrong:
    - "Cypress không chạy được Safari trên iPhone thật, và viết lại 800 test đang ổn định tốn nhiều tháng."
    - "WebKit của Playwright là bản build riêng chạy trên desktop, không phải Safari trên iPhone thật."
    - "Yêu cầu là test thêm Safari trên iPhone. Bỏ nó đi là bỏ luôn nhóm người dùng đó, không giải quyết gì."
---

## Trả lời ngắn

**Selenium**: chuẩn W3C, nhiều ngôn ngữ, trình duyệt thật. **Playwright**: tự chờ, trace tốt, có bản Java. **Cypress**: dễ dùng nhưng chỉ JavaScript.

| | Selenium | Playwright | Cypress |
|---|---|---|---|
| Ngôn ngữ | Java, Python, C#, JS | Java, JS, Python, .NET | JS, TS |
| Tự chờ | không | có | có |
| Safari thật | có | WebKit build riêng | không |
| Nhiều tab | có | có | hạn chế |

**3 ý phải nói:**

1. Chọn theo ngôn ngữ team và trình duyệt phải hỗ trợ.
2. Có bộ Selenium ổn định: đừng viết lại vì thích.
3. Dự án Java mới: cân nhắc Playwright for Java.

## 1. Mạnh yếu thật

- Selenium: phải tự viết wait và tiện ích; bù lại có hệ sinh thái lớn nhất.
- Playwright: `page.getByTestId("pay").click()` tự chờ phần tử sẵn sàng; trace viewer xem lại từng bước khi fail.
- Cypress: chạy trong trình duyệt, xem lại từng bước rất trực quan; khó với nhiều tab, nhiều domain.

## 2. Chuyển công cụ có đáng?

Tính chi phí: viết lại, đào tạo, chạy song song hai bộ một thời gian. Đáng khi bộ cũ flaky triền miên hoặc chậm kéo dài CI. Chuyển dần: test mới viết bằng công cụ mới, test cũ chỉ chuyển khi sửa.

## Câu hỏi nối tiếp

- **Phỏng vấn hỏi "cái nào tốt nhất"?** Hỏi lại ngữ cảnh: ngôn ngữ, trình duyệt, bộ test hiện có.
- **Playwright có thay được Grid?** Có chế độ song song sẵn; vẫn cần nhiều máy khi suite rất lớn.
- **Bẫy:** đổi công cụ để hết flaky. Dữ liệu dùng chung và test phụ thuộc nhau vẫn flaky trên mọi công cụ.
