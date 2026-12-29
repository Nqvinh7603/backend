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

Bạn đang test tay cho một trang bán hàng. Hai tuần ra bản mới một lần, lần nào cũng ngồi bấm lại 60 ca cũ, hết trọn một ngày. Bạn muốn để máy bấm, tìm bài hướng dẫn thì bài nào cũng mở Selenium ra ngay từ phút đầu.

Học theo cách đó thì bạn sớm có một script bấm được nút, nhưng cũng sớm bỏ nó, vì giao diện đổi một lần là script hỏng. Thứ tự dưới đây chậm hơn ở mấy tuần đầu, và bám theo một tính năng: mã giảm 10% cho đơn từ 500.000 đồng.

## Thiết kế test case với giá trị biên và bảng quyết định

Hai tuần đầu chưa cần viết code. Hãy ghi ra giấy những mức tiền bạn sẽ thử cho mã giảm giá. 499.999 không được giảm, 500.000 được, 500.001 được. Lỗi hay nằm đúng ở ranh giới 500.000, vì người viết code dễ nhầm `>` với `>=`. Chọn số sát ranh giới như vậy gọi là giá trị biên, và đi cùng nó là [phân vùng tương đương](https://steelreed.com/interview/automation-testing/equivalence-partitioning-boundary-value/): 600.000 với 700.000 giống nhau, thử một số là đủ.

Ngoài số tiền còn có mã hết hạn, khách mới, khách cũ. Ghép các điều kiện lại thành [bảng quyết định](https://steelreed.com/interview/automation-testing/decision-table-state-transition-testing/) thì thấy ngay mình còn sót ca nào. Nếu test case sai hoặc còn thiếu thì chạy tự động nhanh tới đâu cũng vẫn sót lỗi.

Phỏng vấn automation vẫn hỏi phần này, thường kèm hai câu: [severity khác priority ra sao](https://steelreed.com/interview/automation-testing/bug-life-cycle-severity-priority/) và [smoke, sanity, regression](https://steelreed.com/interview/automation-testing/smoke-sanity-regression-testing/) khác nhau chỗ nào.

## Phần Java cần học cho automation test

Phần này mất hai tới ba tuần, bạn không cần học sâu như dev backend. Class, object và kế thừa là quan trọng nhất, vì ở bước Page Object mỗi trang web sẽ thành một class. `List` và `Map` để giữ dữ liệu test, kiểm danh sách sản phẩm. Exception thì học kỹ một chút: test đỏ là hiện ra một stack trace, và bạn phải tự đọc được nó. Lambda chỉ cần hiểu dòng `wait.until(d -> ...)`. Maven đủ để thêm thư viện và gõ `mvn test`.

Spring, JPA, đa luồng để sau. Chưa biết gì về Java thì đi theo [lộ trình học từ đầu](https://steelreed.com/learn/) tới hết phần exception.

## Selenium WebDriver, explicit wait và locator

Sau Java mới tới Selenium, thư viện điều khiển trình duyệt bằng code. Phần này mất khoảng hai tới ba tuần, bắt đầu từ đoạn code sau:

```java
WebDriver driver = new ChromeDriver();
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
driver.get("https://shop.local/login");
wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='login-submit']"))).click();
```

Dòng đầu mở Chrome. Selenium bây giờ tự tìm driver cho đúng bản Chrome, nên bỏ qua các hướng dẫn bảo tải `chromedriver` về máy. Dòng cuối là dòng đáng học nhất: chờ tới khi nút bấm được, lâu nhất 10 giây, được lúc nào bấm lúc đó. Người mới hay viết `Thread.sleep(3000)` ở chỗ này. Hôm mạng nhanh thì phí ba giây, hôm mạng chậm thì vẫn đỏ. Xem thêm [các kiểu wait](https://steelreed.com/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).

`data-testid` là thuộc tính dev gắn riêng cho test. Nút đổi màu, đổi chỗ, đổi chữ thì test vẫn tìm ra. Trang chưa có thì xin dev thêm, không xin được mới tính tới [các cách chọn locator khác](https://steelreed.com/interview/automation-testing/selenium-locator-strategy-stable-selectors/).

Sau đó tập với [iframe, tab mới, hộp thoại](https://steelreed.com/interview/automation-testing/selenium-iframe-window-alert-file-upload/), và đọc qua [WebDriver nói chuyện với trình duyệt thế nào](https://steelreed.com/interview/automation-testing/selenium-webdriver-architecture-w3c/) vì câu này hay bị hỏi.

## Page Object Model và framework TestNG hoặc JUnit

Bạn đã có 20 test, test nào cũng bắt đầu bằng đăng nhập. Một hôm dev đổi `login-submit` thành `signin-submit`, cả 20 test cùng đỏ và bạn phải sửa 20 chỗ.

Page Object giải quyết đúng vấn đề này. Viết một class `LoginPage` giữ locator và thao tác của trang đăng nhập, test chỉ gọi `loginPage.loginAs(user)`. Lần sau đổi tên nút thì sửa một dòng. Dành khoảng hai tuần cho phần này, cùng với một framework để chạy test. Gặp chữ Page Factory thì xem [bài so sánh](https://steelreed.com/interview/automation-testing/page-object-model-vs-page-factory/).

Framework thì chọn TestNG hoặc JUnit rồi học kỹ một cái, ưu tiên cái mà nơi bạn muốn vào đang dùng. Chưa biết thì mình chọn TestNG cho bộ test giao diện, vì chia nhóm, nạp nhiều bộ dữ liệu và chạy song song đều có sẵn. Dự án Spring đã có JUnit thì dùng luôn JUnit. JUnit nay là bản 6, nhưng tài liệu viết cho JUnit 5 vẫn học được. Chi tiết ở [TestNG hay JUnit](https://steelreed.com/interview/automation-testing/testng-vs-junit5-automation/).

## Test API với REST Assured

Quay lại tờ giấy tuần đầu. Mã giảm giá của bạn có chừng mười tổ hợp. Kiểm qua giao diện thì cả mười lần đều phải đăng nhập, thêm hàng, mở giỏ, chỉ để đọc một con số.

Gọi thẳng API giỏ hàng bằng REST Assured thì nhanh hơn nhiều và ít khi hỏng vì giao diện. Phần lớn quy tắc tính tiền nên kiểm ở đây, giao diện chỉ giữ lại một hai luồng quan trọng nhất, như đặt hàng từ đầu tới cuối. API còn tạo sẵn user và sản phẩm cho test giao diện, không phải bấm từng bước. Phần này học một tới hai tuần, đọc [khi nào test qua API](https://steelreed.com/interview/automation-testing/rest-assured-api-vs-ui-tests/) và [khi nào nên tự động hoá](https://steelreed.com/interview/automation-testing/when-to-automate-vs-manual-testing/).

## Chạy test trên CI với GitHub Actions

Bộ test chỉ chạy trên máy bạn thì người khác trong đội không dùng được. Một tới hai tuần cuối, đưa nó lên [GitHub Actions ở chế độ headless](https://steelreed.com/interview/automation-testing/selenium-headless-ci-github-actions/), mỗi lần đỏ thì chụp lại màn hình. Thêm [báo cáo Allure](https://steelreed.com/interview/automation-testing/allure-report-automation/) để người khác trong đội đọc được, rồi [Selenium Grid với Docker](https://steelreed.com/interview/automation-testing/selenium-grid-parallel-docker/) khi bộ test đã dài và cần chạy song song.

Vị trí mid bị hỏi nhiều về phần này và phần API. Lên CI rồi bạn sẽ gặp test lúc xanh lúc đỏ, khi đó đọc [7 nguyên nhân test flaky](https://steelreed.com/posts/test-flaky-selenium-7-nguyen-nhan/). Muốn biết mình còn thiếu kiến thức nào thì mở [bộ câu hỏi Tester](https://steelreed.com/interview/automation-testing/).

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
