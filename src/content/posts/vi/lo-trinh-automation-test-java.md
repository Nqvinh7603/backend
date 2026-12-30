---
title: "Lộ trình Automation Test với Java cho người mới: học gì trước"
description: "Đang test tay và muốn chuyển sang automation thì học gì trước. Đi từ cách chọn ca test, Java vừa đủ, Selenium, Page Object tới test API và chạy trên CI, bám theo một tính năng mã giảm giá, khoảng 9 tới 14 tuần."
date: 2026-12-14
area: devops-tooling
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [automation-test, selenium, java, testng, rest-assured, roadmap]
---

:::summary
Học cách chọn ca test trước, rồi Java vừa đủ, rồi Selenium. Sau đó tới Page Object, test qua API và chạy trên CI. Học đều thì mất khoảng 9 tới 14 tuần, và có thể bám theo đúng một tính năng từ đầu tới cuối.
:::

Bạn đang test tay cho một trang bán hàng. Hai tuần ra bản mới một lần, lần nào cũng bấm lại 60 ca cũ, hết trọn một ngày. Mở Selenium ra ngay thì sớm có script bấm được nút, nhưng giao diện đổi một lần là script hỏng. Thứ tự dưới đây bám theo một tính năng: mã giảm 10% cho đơn từ 500.000 đồng.

## Thiết kế test case với giá trị biên và bảng quyết định

**Hai tuần đầu học chọn test case, vì test case sai hoặc thiếu thì chạy tự động nhanh tới đâu cũng vẫn sót lỗi.**

| Kỹ thuật | Với mã giảm giá |
| --- | --- |
| Giá trị biên | Thử 499.999 (không giảm), 500.000 và 500.001 (được giảm), vì code dễ nhầm `>` với `>=` |
| [Phân vùng tương đương](https://steelreed.com/interview/automation-testing/equivalence-partitioning-boundary-value/) | 600.000 với 700.000 giống nhau, thử một số là đủ |
| [Bảng quyết định](https://steelreed.com/interview/automation-testing/decision-table-state-transition-testing/) | Ghép số tiền, mã hết hạn, khách mới, khách cũ để thấy ca còn sót |

Phỏng vấn thường hỏi thêm [severity khác priority ra sao](https://steelreed.com/interview/automation-testing/bug-life-cycle-severity-priority/) và [smoke, sanity, regression](https://steelreed.com/interview/automation-testing/smoke-sanity-regression-testing/) khác nhau chỗ nào.

## Phần Java cần học cho automation test

**Hai tới ba tuần là đủ phần Java cần cho test, để Spring, JPA và đa luồng lại sau.**

| Học | Để làm gì |
| --- | --- |
| Class, object, kế thừa | Quan trọng nhất: ở bước Page Object, mỗi trang web thành một class |
| `List`, `Map` | Giữ dữ liệu test, kiểm danh sách sản phẩm |
| Exception | Tự đọc được stack trace khi test đỏ |
| Lambda | Hiểu dòng `wait.until(d -> ...)` |
| Maven | Thêm thư viện, gõ `mvn test` |

Chưa biết gì về Java thì đi theo [lộ trình học từ đầu](https://steelreed.com/learn/) tới hết phần exception.

## Selenium WebDriver, explicit wait và locator

**Chờ đúng điều kiện bằng explicit wait và tìm phần tử bằng `data-testid` thì test ít hỏng nhất.**

Selenium là thư viện điều khiển trình duyệt bằng code, học khoảng hai tới ba tuần:

```java
WebDriver driver = new ChromeDriver();
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
driver.get("https://shop.local/login");
wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='login-submit']"))).click();
```

- Selenium tự tìm driver cho đúng bản Chrome, nên bỏ qua các hướng dẫn bảo tải `chromedriver`.
- Dòng cuối chờ tới khi nút bấm được, lâu nhất 10 giây. `Thread.sleep(3000)` thì mạng nhanh phí ba giây, mạng chậm vẫn đỏ. Xem [các kiểu wait](https://steelreed.com/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).
- `data-testid` là thuộc tính dev gắn riêng cho test, nút đổi màu, đổi chỗ, đổi chữ vẫn tìm ra. Không xin được dev thêm thì tính tới [các cách chọn locator khác](https://steelreed.com/interview/automation-testing/selenium-locator-strategy-stable-selectors/).

Sau đó tập với [iframe, tab mới, hộp thoại](https://steelreed.com/interview/automation-testing/selenium-iframe-window-alert-file-upload/), và đọc [WebDriver nói chuyện với trình duyệt thế nào](https://steelreed.com/interview/automation-testing/selenium-webdriver-architecture-w3c/) vì câu này hay bị hỏi.

## Page Object Model và framework TestNG hoặc JUnit

**Page Object gom locator và thao tác của một trang vào một class, nên đổi tên nút chỉ phải sửa một dòng.**

Ví dụ 20 test đều đăng nhập, dev đổi `login-submit` thành `signin-submit` là phải sửa 20 chỗ. Có class `LoginPage` thì test chỉ gọi `loginPage.loginAs(user)`. Gặp chữ Page Factory thì xem [bài so sánh](https://steelreed.com/interview/automation-testing/page-object-model-vs-page-factory/).

Dành khoảng hai tuần, học kỹ một framework, ưu tiên cái nơi bạn muốn vào đang dùng:

| Framework | Chọn khi |
| --- | --- |
| TestNG | Chưa biết nơi đó dùng gì, viết test giao diện: có sẵn chia nhóm, nạp nhiều bộ dữ liệu, chạy song song |
| JUnit | Dự án Spring đã có JUnit. Nay là bản 6, tài liệu JUnit 5 vẫn học được |

Chi tiết ở [TestNG hay JUnit](https://steelreed.com/interview/automation-testing/testng-vs-junit5-automation/).

## Test API với REST Assured

**Kiểm phần lớn quy tắc tính tiền qua API, giao diện chỉ giữ một hai luồng quan trọng nhất, như đặt hàng từ đầu tới cuối.**

- Mã giảm giá có chừng mười tổ hợp. Qua giao diện thì cả mười lần phải đăng nhập, thêm hàng, mở giỏ.
- Gọi thẳng API bằng REST Assured nhanh hơn nhiều và ít khi hỏng vì giao diện.
- API còn tạo sẵn user và sản phẩm cho test giao diện.

Phần này học một tới hai tuần, đọc [khi nào test qua API](https://steelreed.com/interview/automation-testing/rest-assured-api-vs-ui-tests/) và [khi nào nên tự động hoá](https://steelreed.com/interview/automation-testing/when-to-automate-vs-manual-testing/).

## Chạy test trên CI với GitHub Actions

**Một tới hai tuần cuối, đưa bộ test lên CI để cả đội dùng được.**

1. Chạy trên [GitHub Actions ở chế độ headless](https://steelreed.com/interview/automation-testing/selenium-headless-ci-github-actions/), đỏ thì chụp lại màn hình.
2. Thêm [báo cáo Allure](https://steelreed.com/interview/automation-testing/allure-report-automation/) để người khác đọc được.
3. Bộ test dài thì chạy song song bằng [Selenium Grid với Docker](https://steelreed.com/interview/automation-testing/selenium-grid-parallel-docker/).
4. Gặp test lúc xanh lúc đỏ thì đọc [7 nguyên nhân test flaky](https://steelreed.com/posts/test-flaky-selenium-7-nguyen-nhan/).

Vị trí mid bị hỏi nhiều về phần này và phần API. Muốn biết mình còn thiếu gì thì mở [bộ câu hỏi Tester](https://steelreed.com/interview/automation-testing/).

## Bài tập

### Bài 1: bộ test cho một trang bán hàng mẫu

Viết 5 test giao diện (đăng nhập, tìm sản phẩm, thêm vào giỏ, áp mã giảm giá, đặt hàng) và 10 test API cho giỏ hàng. Chạy trên GitHub Actions, đỏ thì lưu lại ảnh màn hình.

::::deep[Gợi ý Bài 1]
Tạo user và sản phẩm qua API trong `@BeforeMethod`, mỗi test một email có UUID để các test không dùng chung dữ liệu. Viết Page Object cho `LoginPage`, `ProductPage`, `CartPage`. Chỉ luồng đặt hàng cần đi giao diện từ đầu tới cuối, các tổ hợp mã giảm giá kiểm qua API. Trong workflow, chạy `mvn -B test` rồi thêm bước `upload-artifact` với `if: failure()`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| test case | /test keɪs/ | một ca kiểm thử: bước, dữ liệu, kết quả mong đợi | "Each test case has clear steps and an expected result." |
| locator | /ləʊˈkeɪtə/ | cách tìm phần tử trên trang | "We use data-testid locators so UI changes don't break tests." |
| explicit wait | /ɪkˈsplɪsɪt weɪt/ | chờ một điều kiện cụ thể | "An explicit wait replaced every Thread.sleep in the suite." |
| page object | /peɪdʒ ˈɒbdʒekt/ | class gói locator và hành động của một trang | "The page object hides locators from the test." |
| regression suite | /rɪˈɡreʃn swiːt/ | bộ test chạy lại để chắc phần cũ không hỏng | "Our regression suite runs every night on CI." |
