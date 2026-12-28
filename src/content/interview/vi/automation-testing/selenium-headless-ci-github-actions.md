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

Máy CI không có màn hình nên chạy Chrome với `--headless=new` và cỡ cửa sổ cố định. Test fail thì lưu screenshot, HTML trang, log console rồi upload làm artifact để xem lại.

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

## 1. Đặt kích thước cửa sổ khi chạy headless

Cùng một test, laptop xanh mà CI báo không tìm thấy menu. Hãy xem cỡ cửa sổ trước. Headless mặc định mở cửa sổ nhỏ, trang responsive gập menu thành nút hamburger. Đặt cỡ giống màn hình lúc viết test:

```java
var options = new ChromeOptions();
options.addArguments("--headless=new", "--window-size=1920,1080");
WebDriver driver = new ChromeDriver(options);
```

## 2. Chụp screenshot khi test fail

TestNG gọi `onTestFailure` ngay khi test fail, lúc trình duyệt còn mở:

```java
public void onTestFailure(ITestResult r) {     // TestNG ITestListener
  byte[] png = ((TakesScreenshot) driver()).getScreenshotAs(OutputType.BYTES);
  save("target/screenshots/" + r.getName() + ".png", png);
}
```

Với JUnit 5 và 6 thì chụp trong `AfterTestExecutionCallback`, vì nó chạy trước `@AfterEach`. `TestWatcher` chạy sau, tới lúc đó driver thường đã quit. Lưu thêm `driver.getPageSource()` để biết phần tử có trong HTML hay không.

## 3. Upload screenshot làm artifact trên GitHub Actions

Job xong thì runner của GitHub bị xoá, ảnh trong `target/` mất theo. Workflow cần các bước:

1. `actions/setup-java`, rồi `mvn -B test -Dgroups=smoke`.
2. `actions/upload-artifact` cho `target/screenshots`, kèm `if: failure()`. Thiếu điều kiện này thì bước upload bị bỏ qua đúng lúc test fail.

Muốn có video thì chạy trên Selenium Grid trong Docker, thêm container ghi hình.

## Câu hỏi nối tiếp

- **PR chạy gì, ban đêm chạy gì?** PR chạy smoke vài phút, ban đêm chạy regression đầy đủ.
- **Headless có khác trình duyệt thật?** Rất ít với `--headless=new`; khác chủ yếu do cỡ cửa sổ và font.
- **Bẫy:** Chỉ giữ stack trace thì biết dòng nào fail mà không biết màn hình lúc đó hiện gì, đành chạy lại để đoán.
