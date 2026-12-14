---
title: "Lộ trình Automation Test với Java cho người mới: học gì trước"
description: "Đi từ nền tảng kiểm thử, Java vừa đủ, Selenium WebDriver, TestNG hoặc JUnit 5, Page Object, đến API test với REST Assured và chạy trên CI. Mỗi chặng học gì, làm bài tập gì, và câu phỏng vấn nào thường gặp."
date: 2026-12-14
area: devops-tooling
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [automation-test, selenium, java, testng, rest-assured, roadmap]
---

:::summary
```mermaid
flowchart LR
  A["1. Nền tảng kiểm thử"] --> B["2. Java vừa đủ"]
  B --> C["3. Selenium WebDriver"]
  C --> D["4. TestNG / JUnit 5<br/>Page Object"]
  D --> E["5. API test<br/>REST Assured"]
  E --> F["6. CI, báo cáo<br/>chạy song song"]
```

- Học **nền tảng kiểm thử trước**: tự động hoá một ca test tồi chỉ cho ra kết quả tồi nhanh hơn.
- **Java vừa đủ**: class, collection, exception, Maven. Chưa cần Spring.
- Selenium xong thì học ngay **wait và Page Object**, đừng dừng ở "bấm được nút".
- **API test** và **CI** là thứ nhà tuyển dụng hỏi nhiều ở mức middle.

**Đọc tiếp nếu:** bạn đang test tay và muốn chuyển sang automation, hoặc là dev muốn viết test UI tử tế.
:::

## 1. Nền tảng kiểm thử (1–2 tuần)

Trước khi viết code, cần biết **test cái gì**. Phỏng vấn automation vẫn hỏi phần này.

- Thiết kế test case: phân vùng tương đương, giá trị biên, bảng quyết định.
- Vòng đời bug, severity và priority, viết bug report.
- Smoke, sanity, regression khác nhau thế nào.

Câu nên ôn: [vòng đời bug, severity và priority](https://steelreed.com/interview/automation-testing/bug-life-cycle-severity-priority/) · [smoke, sanity, regression](https://steelreed.com/interview/automation-testing/smoke-sanity-regression-testing/).

## 2. Java vừa đủ (2–3 tuần)

Không cần thành dev backend. Cần đọc và viết được:

| Chủ đề | Dùng vào đâu trong test |
| --- | --- |
| Class, object, kế thừa | Page Object, `BasePage` |
| `List`, `Map` | dữ liệu test, kiểm danh sách trên trang |
| Exception, try-with-resources | xử lý lỗi, đóng tài nguyên |
| Maven, `pom.xml` | thêm thư viện, chạy `mvn test` |
| Lambda cơ bản | `wait.until(d -> ...)` |

## 3. Selenium WebDriver (2–3 tuần)

Hiểu **WebDriver nói chuyện với trình duyệt thế nào**, rồi luyện ba thứ quyết định test bền hay không: locator, wait, ngữ cảnh (iframe, tab, alert).

```java
WebDriver driver = new ChromeDriver();
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
driver.get("https://shop.local/login");
wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='login-submit']"))).click();
```

Câu nên ôn: [WebDriver và W3C protocol](https://steelreed.com/interview/automation-testing/selenium-webdriver-architecture-w3c/) · [chọn locator bền](https://steelreed.com/interview/automation-testing/selenium-locator-strategy-stable-selectors/) · [implicit, explicit, fluent wait](https://steelreed.com/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).

## 4. Khung test: TestNG hoặc JUnit 5, Page Object (2 tuần)

Chọn một framework và học sâu: annotation vòng đời, group, data provider, chạy song song. Tổ chức code theo **Page Object** để đổi giao diện chỉ sửa một chỗ.

Câu nên ôn: [TestNG hay JUnit 5](https://steelreed.com/interview/automation-testing/testng-vs-junit5-automation/) · [Page Object Model và Page Factory](https://steelreed.com/interview/automation-testing/page-object-model-vs-page-factory/).

## 5. API test với REST Assured (1–2 tuần)

Phần lớn quy tắc nghiệp vụ nên kiểm qua API: nhanh hơn, ít vỡ hơn UI. Dùng API để tạo dữ liệu cho test UI.

Câu nên ôn: [REST Assured và khi nào test qua API](https://steelreed.com/interview/automation-testing/rest-assured-api-vs-ui-tests/) · [khi nào nên tự động hoá](https://steelreed.com/interview/automation-testing/when-to-automate-vs-manual-testing/).

## 6. CI, báo cáo, chạy song song (1–2 tuần)

Chạy headless trên GitHub Actions, chụp màn hình khi fail, báo cáo Allure, rồi Selenium Grid với Docker. Đây là phần phân biệt người "viết được script" với người "dựng được bộ test cho đội".

## 7. Bài tập cuối lộ trình

### Bài 1: bộ test cho một trang bán hàng mẫu

Viết 5 test UI (đăng nhập, tìm sản phẩm, thêm giỏ, áp mã giảm giá, đặt hàng) và 10 test API cho giỏ hàng. Chạy trên GitHub Actions, lưu screenshot khi fail.

::::deep[Gợi ý Bài 1]
Tạo user và sản phẩm qua API trong `@BeforeMethod`, mỗi test một email có UUID. Page Object cho LoginPage, ProductPage, CartPage. Chỉ luồng đặt hàng cần UI từ đầu đến cuối; các tổ hợp mã giảm giá kiểm qua API. Workflow: `mvn -B test`, bước `upload-artifact` với `if: failure()`.
::::

## Tóm tắt

- Nền tảng kiểm thử trước, công cụ sau.
- Java vừa đủ để viết Page Object và đọc stack trace.
- Selenium: locator bền và explicit wait quan trọng hơn thuộc lệnh.
- TestNG hoặc JUnit 5, Page Object, rồi API test với REST Assured.
- CI, báo cáo và chạy song song đưa bạn lên mức middle.

Toàn bộ câu phỏng vấn của chủ đề: [Tester: Manual và Automation](https://steelreed.com/interview/automation-testing/). Bài tiếp theo: [test flaky trong Selenium: 7 nguyên nhân và cách sửa](https://steelreed.com/posts/test-flaky-selenium-7-nguyen-nhan/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| test case | /test keɪs/ | một ca kiểm thử: bước, dữ liệu, kết quả mong đợi | "Each test case has clear steps and an expected result." |
| locator | /ləʊˈkeɪtə/ | cách tìm phần tử trên trang | "We use data-testid locators so UI changes don't break tests." |
| explicit wait | /ɪkˈsplɪsɪt weɪt/ | chờ một điều kiện cụ thể | "An explicit wait replaced every Thread.sleep in the suite." |
| page object | /peɪdʒ ˈɒbdʒekt/ | class gói locator và hành động của một trang | "The page object hides locators from the test." |
| regression suite | /rɪˈɡreʃn swiːt/ | bộ test chạy lại để chắc phần cũ không hỏng | "Our regression suite runs every night on CI." |
