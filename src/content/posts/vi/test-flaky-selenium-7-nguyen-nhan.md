---
title: "Test flaky trong Selenium: 7 nguyên nhân và cách sửa"
description: "Test lúc xanh lúc đỏ dù code không đổi làm cả đội mất niềm tin vào bộ test. Bảy nguyên nhân hay gặp nhất trong Selenium với Java (sleep, wait sai, locator yếu, stale element, dữ liệu dùng chung, phụ thuộc thứ tự, môi trường CI) và cách sửa tận gốc từng cái."
date: 2026-12-14
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
tags: [automation-test, selenium, flaky-test, wait, ci]
---

:::summary
```mermaid
flowchart LR
  F["Test flaky"] --> T["Thời gian: sleep, wait sai"]
  F --> L["Locator yếu, stale element"]
  F --> D["Dữ liệu dùng chung, thứ tự test"]
  F --> E["Môi trường CI khác máy local"]
```

- Flaky luôn có nguyên nhân; **retry chỉ giấu nó**.
- Phần lớn đến từ **chờ sai cách** và **dữ liệu dùng chung**.
- Tái hiện bằng cách **chạy lặp** một test nhiều lần, xem screenshot và log.
- Đo tỉ lệ flaky từng test, **cách ly** test vượt ngưỡng và sửa có hạn.

**Đọc tiếp nếu:** bộ test Selenium của bạn đỏ vài test mỗi đêm và không ai còn tin nó.
:::

## 1. Vấn đề

Suite 300 test chạy mỗi đêm. Mỗi sáng có 4–8 test đỏ, chạy lại thì xanh. Dần dần ai cũng bấm "re-run" thay vì đọc lỗi, và một bug thật lọt ra production vì "chắc lại flaky".

## 2. Bảy nguyên nhân

### 2.1 `Thread.sleep`

Ngủ cố định: máy chậm thì thiếu, máy nhanh thì phí. Thay bằng explicit wait theo điều kiện. Chi tiết: [implicit, explicit, fluent wait](https://steelreed.com/interview/automation-testing/selenium-implicit-explicit-fluent-wait/).

### 2.2 Chờ sai điều kiện, hoặc trộn implicit và explicit

`presenceOfElementLocated` chỉ nói phần tử có trong DOM, chưa chắc bấm được. Spinner còn che thì click trượt. Chờ `elementToBeClickable` hoặc chờ spinner biến mất. Tắt implicit wait.

### 2.3 Locator bám bố cục

XPath tuyệt đối, class sinh tự động, vị trí thứ n. Đổi layout một chút là vỡ, có khi tìm nhầm phần tử khác. Dùng `data-testid`. Chi tiết: [chọn locator bền](https://steelreed.com/interview/automation-testing/selenium-locator-strategy-stable-selectors/).

### 2.4 Stale element

Giữ `WebElement` qua lần trang vẽ lại (lọc bảng, React re-render). Giữ `By`, tìm lại sau khi trang ổn định.

```java
WebElement old = driver.findElement(FIRST_ROW);
driver.findElement(FILTER).click();
wait.until(ExpectedConditions.stalenessOf(old));
String text = wait.until(ExpectedConditions.visibilityOfElementLocated(FIRST_ROW)).getText();
```

Chi tiết: [StaleElementReferenceException](https://steelreed.com/interview/automation-testing/selenium-stale-element-flaky-tests/).

### 2.5 Dữ liệu dùng chung

Mọi test đăng nhập cùng một tài khoản, cùng một giỏ hàng. Chạy song song là giẫm nhau. Mỗi test tự tạo dữ liệu qua API với hậu tố duy nhất. Chi tiết: [dữ liệu test và cấu hình môi trường](https://steelreed.com/interview/automation-testing/automation-test-data-environment-config/).

### 2.6 Test phụ thuộc thứ tự

Test B dùng đơn hàng do test A tạo. Chạy lẻ B, hoặc đổi thứ tự, là đỏ. Mỗi test phải tự chuẩn bị điều kiện của nó.

### 2.7 Môi trường CI khác máy local

Headless mở cửa sổ nhỏ nên trang hiện bản mobile, máy CI chậm hơn, nhiều test chạy cùng lúc tranh CPU. Đặt `--window-size=1920,1080`, giới hạn số phiên song song theo CPU. Chi tiết: [chạy headless trên GitHub Actions](https://steelreed.com/interview/automation-testing/selenium-headless-ci-github-actions/).

## 3. Quy trình xử lý

| Bước | Làm gì |
| --- | --- |
| Phát hiện | ghi kết quả mỗi lần chạy, tính tỉ lệ fail từng test |
| Tái hiện | chạy lặp 20–50 lần, bật screenshot, HTML, log console |
| Cách ly | test vượt ngưỡng ra khỏi bộ chặn merge, có người nhận |
| Sửa | sửa gốc theo 7 nhóm trên, không tăng timeout bừa |
| Ngăn | cấm `Thread.sleep` bằng lint, review code test |

## 4. Bài tập

### Bài 1: test lúc xanh lúc đỏ

Test "thêm vào giỏ" đỏ khoảng 1/10 lần trên CI với lỗi `ElementClickInterceptedException`. Máy local chưa bao giờ đỏ. Bạn điều tra và sửa thế nào?

::::deep[Lời giải Bài 1]
Exception này nghĩa là có phần tử khác che nút lúc click, thường là spinner, toast hay banner cookie. Máy CI chậm hơn nên spinner còn hiện lâu hơn. Xem screenshot lúc fail để biết cái gì che. Sửa: chờ `invisibilityOfElementLocated(spinner)` rồi `elementToBeClickable(nút)`; banner cookie thì đóng một lần trong bước chuẩn bị hoặc đặt cookie chấp nhận qua code. Không dùng click bằng JavaScript để lách, vì người dùng thật cũng bị che.
::::

## Tóm tắt

- Flaky có nguyên nhân cụ thể; retry chỉ là băng dán.
- Chờ theo điều kiện, tắt implicit wait, bỏ `Thread.sleep`.
- Locator `data-testid`, giữ `By`, tìm lại sau khi trang vẽ lại.
- Mỗi test tự tạo dữ liệu, không phụ thuộc thứ tự.
- CI: cỡ cửa sổ cố định, số phiên song song vừa sức máy.
- Đo, cách ly, sửa có hạn để đội tin lại bộ test.

Bài trước: [lộ trình Automation Test với Java cho người mới](https://steelreed.com/posts/lo-trinh-automation-test-java/). Toàn bộ câu phỏng vấn: [Tester: Manual và Automation](https://steelreed.com/interview/automation-testing/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| flaky test | /ˈfleɪki test/ | test lúc xanh lúc đỏ dù code không đổi | "We track the flaky rate of every test." |
| quarantine | /ˈkwɒrəntiːn/ | cách ly test không ổn định khỏi bộ chặn merge | "Flaky tests go into quarantine with an owner." |
| stale element | /steɪl ˈelɪmənt/ | phần tử đã tìm không còn trong DOM | "The table re-rendered, so the element went stale." |
| race condition | /reɪs kənˈdɪʃn/ | kết quả phụ thuộc thứ tự hai việc chạy cùng lúc | "Clicking before the spinner disappears is a race condition." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "Retries hide the root cause instead of fixing it." |
