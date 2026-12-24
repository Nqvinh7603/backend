---
title: "Selenium WebDriver hoạt động thế nào? W3C WebDriver protocol là gì?"
level: junior
access: free
order: 310
subtopic: selenium-basics
tags: [selenium, webdriver, w3c, automation-test]
posts: [lo-trinh-automation-test-java]
related: [selenium-locator-strategy-stable-selectors, selenium-grid-parallel-docker, selenium-vs-playwright-vs-cypress]
quiz:
  question: "Code Java gọi driver.findElement(...). Lệnh này đi tới trình duyệt bằng đường nào?"
  options:
    - "Selenium chèn JavaScript vào trang rồi gọi thẳng hàm của trang"
    - "Selenium điều khiển chuột và bàn phím của hệ điều hành"
    - "Gửi HTTP request theo chuẩn W3C tới driver, driver điều khiển trình duyệt"
    - "Đọc file HTML đã tải về rồi tìm phần tử trong file đó"
  answer: 2
  why: "Client library biến mỗi lệnh thành một HTTP request JSON theo chuẩn W3C WebDriver, gửi tới driver (chromedriver, geckodriver). Driver dùng cơ chế tự động hoá riêng của trình duyệt để làm lệnh rồi trả kết quả."
  wrong:
    - "Đó là cách Selenium RC cũ làm. WebDriver gửi lệnh từ ngoài trình duyệt, qua HTTP tới driver."
    - "Selenium không đụng tới chuột hay bàn phím của hệ điều hành. Driver ra lệnh thẳng cho trình duyệt."
    - "Phần tử được tìm trong DOM đang sống của trình duyệt, gồm cả phần JavaScript vẽ thêm, không phải trong file HTML."
---

## Trả lời ngắn

Mỗi lệnh của test thành một **HTTP request** theo chuẩn **W3C WebDriver**, gửi tới **driver**; driver điều khiển trình duyệt rồi trả JSON.

```mermaid
flowchart LR
  T["Test Java<br/>selenium-java"] -->|"HTTP + JSON (W3C)"| D["chromedriver<br/>geckodriver"]
  D --> B["Chrome, Firefox"]
  T -->|"chạy từ xa"| G["Selenium Grid"] --> D
```

**3 ý phải nói:**

1. Ba phần: client library, driver, trình duyệt.
2. W3C: mọi trình duyệt hiểu cùng lệnh.
3. Mỗi lệnh là một lượt gọi mạng.

## 1. Một lệnh đi qua những đâu?

Giống gọi món qua người phục vụ: bạn (test) nói món, người phục vụ (driver) vào bếp (trình duyệt) làm.

```java
WebDriver driver = new ChromeDriver();      // khởi động chromedriver, mở session
driver.get("https://shop.local/login");     // POST /session/{id}/url
driver.findElement(By.id("email"));         // POST /session/{id}/element
driver.quit();                               // DELETE /session/{id}
```

## 2. Driver lấy ở đâu?

Từ Selenium 4.6, **Selenium Manager** tự tải driver khớp phiên bản trình duyệt. Không cần tải tay hay thêm thư viện quản lý driver như trước.

## 3. Chuẩn W3C mang lại gì?

- Một API cho Chrome, Firefox, Edge, Safari.
- Chạy local hay qua Grid đều cùng giao thức (`RemoteWebDriver`).
- Mới hơn có **WebDriver BiDi** (WebSocket hai chiều): nghe log console, chặn request mạng.

## Câu hỏi nối tiếp

- **Vì sao test Selenium chậm hơn unit test?** Mỗi bước là một lượt gọi mạng và trình duyệt phải vẽ trang thật.
- **Quên `driver.quit()` thì sao?** Process trình duyệt và driver còn chạy, máy CI dần hết RAM.
- **Bẫy:** "Selenium là công cụ test." Selenium chỉ điều khiển trình duyệt; assert và báo cáo là việc của TestNG, JUnit.
