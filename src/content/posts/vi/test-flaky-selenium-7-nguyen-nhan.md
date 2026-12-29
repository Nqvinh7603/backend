---
title: "Test flaky trong Selenium: 7 nguyên nhân và cách sửa"
description: "Mỗi sáng 4 tới 8 test Selenium đỏ, chạy lại thì xanh, và rồi một bug thật lọt qua vì ai cũng nghĩ \"chắc lại flaky\". Cách bắt cho được một test như thế, bảy nguyên nhân hay gặp cùng cách sửa, và làm gì với nó trong lúc chưa sửa kịp."
date: 2026-12-14
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [automation-test, selenium, flaky-test, wait, ci]
---

:::summary
Test lúc xanh lúc đỏ luôn có nguyên nhân, chạy lại chỉ làm nó khuất đi. Phần lớn là do test bấm trước khi trang sẵn sàng, hoặc do hai test dùng chung dữ liệu. Chạy lặp một test vài chục lần, xem ảnh chụp lúc đỏ, rồi sửa đúng chỗ. Test chưa sửa kịp thì tách ra khỏi bộ chặn merge và giao cho một người.
:::

Bộ test có 300 bài, chạy mỗi đêm. Sáng nào cũng có 4 tới 8 bài đỏ, bấm chạy lại thì xanh. Dần dần không ai mở lỗi ra đọc nữa, cứ đỏ là bấm "re-run". Rồi một hôm có bài đỏ vì bug thật. Người trực bấm chạy lại hai lần, tới lần xanh thì cho qua, và bug lên production.

```mermaid
flowchart LR
  F["Test flaky"] --> T["Thời gian: sleep, wait sai"]
  F --> L["Locator yếu, stale element"]
  F --> D["Dữ liệu dùng chung, thứ tự test"]
  F --> E["Môi trường CI khác máy local"]
```

## Chạy lặp test flaky và chụp màn hình khi test đỏ

Đọc code test rồi đoán thường mất cả buổi mà sửa nhầm chỗ. Chọn một bài hay đỏ, chạy lặp nó 20 tới 50 lần, bật chụp màn hình, lưu HTML và log console mỗi khi đỏ. Nhìn ảnh lúc đỏ thường biết ngay: spinner còn quay, banner cookie che mất nút, hoặc trang đang hiện bản mobile.

Chạy lặp mà không đỏ lần nào thì bạn cũng biết thêm một điều. Bài đó có thể chỉ đỏ khi chạy chung với bài khác, hoặc chỉ đỏ trên máy CI.

## Test flaky vì Thread.sleep, chờ sai điều kiện và stale element

Nguyên nhân thứ nhất là `Thread.sleep`. Chờ cố định 2 giây thì máy chậm vẫn không đủ, còn máy nhanh thì mất thời gian vô ích. Đổi sang chờ theo điều kiện, tức explicit wait.

Thứ hai là chờ nhầm điều kiện. `presenceOfElementLocated` chỉ nói phần tử đã có trong trang, có thể spinner vẫn đang che nó. Muốn bấm thì chờ `elementToBeClickable`, và chờ spinner biến mất. Cũng tắt implicit wait đi, vì [trộn hai kiểu chờ](https://steelreed.com/interview/automation-testing/selenium-implicit-explicit-fluent-wait/) làm thời gian chờ khó đoán.

Thứ ba là giữ một phần tử quá lâu. Bạn tìm được dòng đầu của bảng, bấm lọc, bảng vẽ lại, và phần tử bạn đang giữ không còn trên trang nữa. Selenium báo `StaleElementReferenceException`. Hãy giữ locator (`By`), đợi dòng cũ bị gỡ khỏi trang rồi tìm lại:

```java
WebElement old = driver.findElement(FIRST_ROW);
driver.findElement(FILTER).click();
wait.until(ExpectedConditions.stalenessOf(old));
String text = wait.until(ExpectedConditions.visibilityOfElementLocated(FIRST_ROW)).getText();
```

Đoạn này đúng khi bảng được vẽ mới hoàn toàn. Có trang chỉ thay chữ trong dòng cũ, khi đó `stalenessOf` chờ tới hết timeout rồi báo lỗi, và bạn nên chờ theo nội dung của dòng. Thêm ví dụ ở [bài về stale element](https://steelreed.com/interview/automation-testing/selenium-stale-element-flaky-tests/).

## Test flaky vì locator phụ thuộc bố cục trang

Thứ tư là locator phụ thuộc vào bố cục, như XPath đi từ gốc trang, class do công cụ build sinh ra, hay "nút thứ ba". Chỉ cần thêm một banner là nó trỏ sang nút khác, và có khi test vẫn xanh vì bấm nhầm mà không lỗi. Nhờ dev thêm `data-testid` cho những chỗ test hay dùng. [Cách chọn locator bền](https://steelreed.com/interview/automation-testing/selenium-locator-strategy-stable-selectors/) nói thêm về trường hợp không sửa được HTML.

## Test flaky vì dùng chung dữ liệu và phụ thuộc thứ tự chạy

Thứ năm là dữ liệu dùng chung. Mọi bài đăng nhập cùng một tài khoản thì khi chạy song song, bài này thêm hàng vào giỏ trong lúc bài kia đang đếm giỏ. Cho mỗi bài tự tạo tài khoản và dữ liệu qua API, tên có đuôi không trùng nhau.

Thứ sáu là phụ thuộc thứ tự. Bài B dùng đơn hàng mà bài A tạo ra, nên chạy riêng B là đỏ. Đảo thứ tự chạy thì những bài phụ thuộc bài khác sẽ đỏ. [Dữ liệu test và cấu hình môi trường](https://steelreed.com/interview/automation-testing/automation-test-data-environment-config/) có cách tổ chức cho cả hai.

## Test flaky vì máy CI khác máy local

Thứ bảy là máy CI khác máy bạn. Chạy headless thì cửa sổ nhỏ, trang chuyển sang bản mobile, nút bạn cần nằm trong menu ẩn. Đặt `--window-size=1920,1080`. Máy CI cũng ít CPU hơn, mở nhiều trình duyệt cùng lúc thì trình duyệt nào cũng chậm, nên giới hạn số phiên theo số CPU. Cấu hình đầy đủ ở [bài chạy headless trên GitHub Actions](https://steelreed.com/interview/automation-testing/selenium-headless-ci-github-actions/).

## Tách test flaky khỏi bộ chặn merge khi chưa sửa kịp

Ghi lại kết quả từng bài qua mỗi đêm để biết bài nào hay đỏ. Bài đỏ quá mức cả team đã chốt thì đưa ra khỏi bộ chặn merge, vẫn chạy hằng đêm, có tên người nhận và hạn sửa. Không có hạn thì các bài đã tách ra sẽ bị bỏ quên, và phần chức năng chúng từng kiểm không còn ai kiểm.

Tăng timeout mà chưa tìm ra nguyên nhân thì ít hôm nữa test lại đỏ. Riêng `Thread.sleep` nên chặn bằng một luật lint, để người mới vào không thêm lại.

## Bài tập

### Bài 1: Test đỏ vì ElementClickInterceptedException trên CI

Test "thêm vào giỏ" đỏ khoảng 1/10 lần trên CI với lỗi `ElementClickInterceptedException`. Máy local chưa bao giờ đỏ. Bạn điều tra và sửa thế nào?

::::deep[Lời giải Bài 1]
Lỗi này nghĩa là lúc bấm có phần tử khác nằm đè lên nút, thường là spinner, toast hay banner cookie. Máy CI chậm hơn nên spinner ở lại lâu hơn, vì vậy local không gặp. Xem ảnh chụp lúc đỏ để biết đúng là cái nào.

Nếu là spinner thì chờ `invisibilityOfElementLocated(spinner)` rồi `elementToBeClickable(nút)`. Nếu là banner cookie thì đóng nó một lần ở bước chuẩn bị, hoặc đặt sẵn cookie đồng ý.

Đừng bấm nút qua JavaScript để tránh lỗi này. JavaScript bấm được cả nút đang bị che, còn người dùng thật thì không, nên test sẽ bỏ sót lỗi giao diện.
::::

Mới bắt đầu với Selenium thì xem [lộ trình Automation Test với Java](https://steelreed.com/posts/lo-trinh-automation-test-java/). Sắp phỏng vấn thì có [bộ câu hỏi cho tester](https://steelreed.com/interview/automation-testing/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| flaky test | /ˈfleɪki test/ | test lúc xanh lúc đỏ dù code không đổi | "We track the flaky rate of every test." |
| quarantine | /ˈkwɒrəntiːn/ | cách ly test không ổn định khỏi bộ chặn merge | "Flaky tests go into quarantine with an owner." |
| stale element | /steɪl ˈelɪmənt/ | phần tử đã tìm không còn trong DOM | "The table re-rendered, so the element went stale." |
| race condition | /reɪs kənˈdɪʃn/ | kết quả phụ thuộc thứ tự hai việc chạy cùng lúc | "Clicking before the spinner disappears is a race condition." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "Retries hide the root cause instead of fixing it." |
