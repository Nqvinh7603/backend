---
title: "Chạy Selenium headless trên CI (GitHub Actions) thế nào? Lưu screenshot và video khi test fail ra sao?"
level: mid
access: pro
order: 520
subtopic: flaky-ci
tags: [selenium, headless, ci, github-actions, screenshot]
posts: [test-flaky-selenium-7-nguyen-nhan]
related: [allure-report-automation, selenium-grid-parallel-docker, selenium-stale-element-flaky-tests]
quiz:
  question: "Test xanh ở máy local nhưng trên CI headless không tìm thấy menu. Kiểm tra gì trước?"
  options:
    - "Kích thước cửa sổ: headless mặc định nhỏ nên trang hiện bản mobile"
    - "Phiên bản Java trên CI"
    - "Múi giờ của máy CI"
    - "Số CPU của runner"
  answer: 0
  why: "Cửa sổ headless mặc định nhỏ hơn màn hình lúc viết test (headless cũ là 800x600), trang responsive gập menu thành nút hamburger. Đặt --window-size=1920,1080 để giống màn hình khi viết test."
  wrong:
    - "Sai phiên bản Java thường làm hỏng lúc build hoặc khởi động, không làm riêng một cái menu biến mất."
    - "Múi giờ ảnh hưởng tới test về ngày giờ, không quyết định menu có hiện trên trang hay không."
    - "Ít CPU làm test chậm và dễ timeout, nhưng menu bị gập là do bề rộng trang."
---

## Trả lời ngắn

Trên CI không có màn hình nên chạy **headless** (`--headless=new`) với **kích thước cửa sổ cố định**. Khi test fail, tự động lưu **screenshot, HTML trang, log console** rồi upload làm **artifact** để xem lại.

```mermaid
flowchart LR
  P["Push / PR"] --> R["Runner Ubuntu<br/>Chrome có sẵn"]
  R --> T["mvn test -Dgroups=smoke"]
  T -->|"fail"| A["Screenshot, HTML, log<br/>upload-artifact"]
  T --> REP["Báo cáo Allure"]
```

**3 ý phải nói:**

1. Headless kèm `--window-size=1920,1080`.
2. Listener chụp màn hình lúc fail.
3. Upload artifact với `if: failure()`.

## 1. Cấu hình trình duyệt

Như chụp ảnh thẻ: phải đúng khổ ảnh, không thì ảnh khác hẳn.

```java
var options = new ChromeOptions();
options.addArguments("--headless=new", "--window-size=1920,1080");
WebDriver driver = new ChromeDriver(options);
```

## 2. Chụp khi fail

```java
public void onTestFailure(ITestResult r) {     // TestNG ITestListener
  byte[] png = ((TakesScreenshot) driver()).getScreenshotAs(OutputType.BYTES);
  save("target/screenshots/" + r.getName() + ".png", png);
}
```

JUnit 5: chụp trong `AfterTestExecutionCallback` (chạy trước `@AfterEach`); `TestWatcher` chạy sau `@AfterEach`, driver thường đã quit. Lưu thêm `driver.getPageSource()`.

## 3. Workflow GitHub Actions

- `actions/setup-java`, rồi `mvn -B test -Dgroups=smoke`.
- Bước `actions/upload-artifact` với `if: failure()` cho `target/screenshots`.
- Video: chạy trên Selenium Grid Docker có container ghi video.

## Câu hỏi nối tiếp

- **PR chạy gì, ban đêm chạy gì?** PR: smoke vài phút. Ban đêm: regression đầy đủ.
- **Headless có khác trình duyệt thật?** Rất ít với `--headless=new`; khác chủ yếu do cỡ cửa sổ, font.
- **Bẫy:** chỉ lưu stack trace. Không có screenshot thì gần như không đoán được vì sao UI fail.
