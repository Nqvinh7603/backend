---
title: "Implicit wait, explicit wait và fluent wait khác nhau thế nào? Vì sao không nên trộn chúng?"
level: mid
access: pro
order: 330
subtopic: selenium-basics
tags: [selenium, wait, webdriverwait, flaky-test]
posts: [test-flaky-selenium-7-nguyen-nhan]
related: [selenium-stale-element-flaky-tests, selenium-locator-strategy-stable-selectors]
quiz:
  question: "Suite đặt implicit wait 10 giây và dùng thêm WebDriverWait 15 giây. Điều gì dễ xảy ra?"
  options:
    - "Selenium tự lấy giá trị nhỏ hơn nên test chạy nhanh hơn"
    - "Explicit wait ghi đè implicit wait, không có gì thay đổi"
    - "Test báo lỗi biên dịch vì hai loại wait xung đột"
    - "Thời gian chờ khó đoán, có lúc kéo dài hơn cả 15 giây"
  answer: 3
  why: "Mỗi lần explicit wait thử tìm phần tử, implicit wait lại chờ bên trong lệnh findElement. Hai bộ hẹn giờ chồng lên nhau nên thời gian chờ thật khó đoán và test hỏng chậm hơn. Tài liệu Selenium khuyên không trộn."
  wrong:
    - "Selenium không chọn một trong hai. Cả hai cùng chạy và chồng lên nhau, nên thường chờ lâu hơn."
    - "Explicit wait không tắt implicit wait: mỗi lần nó thử `findElement`, implicit wait vẫn chờ bên trong."
    - "Code vẫn biên dịch và chạy bình thường. Vấn đề chỉ lộ lúc chạy, ở thời gian chờ."
---

## Trả lời ngắn

**Implicit** áp cho mọi `findElement`. **Explicit** chờ **một điều kiện cụ thể** (hiện, bấm được). **Fluent** là explicit tự chỉnh chu kỳ thử. Dùng explicit, tắt implicit.

| Loại | Chờ cái gì | Nên dùng |
|---|---|---|
| Implicit | phần tử có trong DOM | không |
| Explicit | điều kiện cụ thể | có, mặc định |
| Fluent | điều kiện + chu kỳ riêng | khi cần chỉnh |
| `Thread.sleep` | đủ số giây | không bao giờ |

**3 ý phải nói:**

1. Chờ điều kiện, không chờ số giây.
2. Trộn implicit và explicit làm thời gian chờ khó đoán.
3. "Có trong DOM" chưa phải "bấm được".

## 1. Explicit wait trông thế nào?

Như chờ đèn xanh rồi mới đi, thay vì đếm đủ 30 giây.

```java
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
WebElement pay = wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='pay']")));
pay.click();
wait.until(ExpectedConditions.urlContains("/orders/"));
```

## 2. Fluent wait để làm gì?

Khi cần thử dày hơn hoặc bỏ qua exception riêng, ví dụ chờ đơn hàng đổi trạng thái sau khi job nền chạy:

```java
Wait<WebDriver> wait = new FluentWait<>(driver)
    .withTimeout(Duration.ofSeconds(30)).pollingEvery(Duration.ofMillis(500))
    .ignoring(StaleElementReferenceException.class);
```

## 3. Vì sao `Thread.sleep` hại?

Ngủ 3 giây: máy CI chậm thì vẫn thiếu, máy nhanh thì phí. 500 test × 3 giây là 25 phút chờ vô ích.

## Câu hỏi nối tiếp

- **Đặt timeout bao nhiêu?** 10–15 giây cho UI; cần lâu hơn là dấu hiệu nên kiểm qua API.
- **Spinner che nút thì chờ gì?** `invisibilityOfElementLocated(spinner)` rồi mới bấm.
- **Bẫy:** "`presenceOfElementLocated` là đủ." Phần tử có trong DOM vẫn có thể ẩn hoặc bị che.
