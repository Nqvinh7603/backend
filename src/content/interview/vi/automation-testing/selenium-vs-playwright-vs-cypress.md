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

Bộ Selenium đang ổn định thì giữ. Dự án Java mới thì thử Playwright trước. Cypress hợp với team viết JavaScript.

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

## 1. Giữ Selenium để chạy Safari trên iPhone thật

Bộ 800 test đang xanh thì giữ nguyên, chạy thêm trên Grid hoặc dịch vụ cloud có iPhone thật. Selenium điều khiển được Safari thật qua `safaridriver`. WebKit của Playwright là bản build riêng trên desktop, còn Cypress không chạy trên iPhone. Viết lại 800 test tốn nhiều tháng.

## 2. Chọn Playwright cho dự án Java mới

Playwright đỡ việc hơn. `page.getByTestId("pay").click()` tự chờ nút sẵn sàng, còn Selenium thì bạn phải viết wait. Test fail thì mở trace viewer xem lại từng bước. Selenium bù lại bằng hệ sinh thái lớn nhất.

Cypress xem từng bước rất trực quan, nhưng vướng khi luồng qua nhiều tab hay domain, và team Java phải viết test bằng ngôn ngữ khác.

## 3. Khi nào nên chuyển khỏi Selenium

Khi bộ cũ kéo dài CI, hoặc flaky vì những chỗ chờ mà công cụ mới lo được. Phải bảo trì hai bộ một thời gian, nên chuyển dần: test mới dùng công cụ mới, test cũ khi nào phải sửa thì chuyển.

## Câu hỏi nối tiếp

- **Phỏng vấn hỏi "cái nào tốt nhất"?** Hỏi lại ngôn ngữ của team, trình duyệt cần hỗ trợ, bộ test hiện có.
- **Playwright có thay được Grid?** Bản Node có sẵn chạy song song và chia shard; bản Java dựa vào JUnit, TestNG.
- **Bẫy:** Đổi công cụ để hết flaky. Dữ liệu dùng chung và test phụ thuộc nhau vẫn theo sang bên mới.
