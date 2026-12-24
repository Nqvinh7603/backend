---
title: "Xử lý iframe, nhiều tab, alert và upload file trong Selenium thế nào?"
level: mid
access: pro
order: 340
subtopic: selenium-basics
tags: [selenium, iframe, window-handle, alert, file-upload]
related: [selenium-implicit-explicit-fluent-wait, selenium-grid-parallel-docker]
quiz:
  question: "Test upload file chạy ổn ở máy local nhưng fail trên Selenium Grid. Nguyên nhân hay gặp nhất?"
  options:
    - "Grid không hỗ trợ thẻ input type=file"
    - "File nằm trên máy chạy test, node Grid không thấy: cần LocalFileDetector"
    - "Phải bấm nút Browse rồi chọn file bằng Robot class"
    - "Trình duyệt trên Grid luôn chặn upload"
  answer: 1
  why: "sendKeys(đường dẫn) gửi đường dẫn tới trình duyệt. Trên Grid, trình duyệt chạy ở máy khác nên không thấy file. setFileDetector(new LocalFileDetector()) làm client gửi nội dung file lên node trước."
  wrong:
    - "Grid chỉ chuyển lệnh WebDriver tới node, `sendKeys` vào `input type=file` vẫn chạy. Vấn đề là file nằm ở máy khác."
    - "`Robot` điều khiển bàn phím của máy chạy test, không với tới hộp thoại trên node. `sendKeys` đường dẫn là đủ."
    - "Trình duyệt trên node vẫn upload bình thường khi file có ở máy đó."
---

## Trả lời ngắn

Selenium làm việc với **một ngữ cảnh** mỗi lúc: iframe, tab, alert phải **switchTo()** sang rồi quay lại. Upload thì **sendKeys đường dẫn** vào `input[type=file]`.

| Tình huống | Lệnh |
|---|---|
| iframe | `switchTo().frame(...)`, xong `defaultContent()` |
| Tab mới | `getWindowHandles()` rồi `switchTo().window(h)` |
| Alert | `switchTo().alert().accept()` |
| Upload | `sendKeys("/abs/path")` vào input file |

**3 ý phải nói:**

1. Không thấy phần tử trong iframe: chưa switch.
2. Chờ bằng điều kiện rồi mới switch.
3. Hộp chọn file của hệ điều hành nằm ngoài Selenium.

## 1. iframe và tab

Như đọc trang báo có khung quảng cáo: muốn đọc chữ trong khung phải nhìn vào khung trước.

```java
wait.until(ExpectedConditions.frameToBeAvailableAndSwitchToIt(By.cssSelector("iframe#payment")));
driver.findElement(By.name("cardNumber")).sendKeys("4111111111111111");
driver.switchTo().defaultContent();
```

Tab mới: lưu handle cũ, chờ `numberOfWindowsToBe(2)`, chuyển sang handle còn lại, xong thì đóng và quay về handle cũ.

## 2. Alert

```java
Alert alert = wait.until(ExpectedConditions.alertIsPresent());
alert.accept();   // hoặc dismiss(), getText()
```

## 3. Upload và download

- Upload: `input.sendKeys(file.getAbsolutePath())`. Trên Grid thêm `((RemoteWebDriver) driver).setFileDetector(new LocalFileDetector())`.
- Download: đặt thư mục tải trong `ChromeOptions`, hoặc gọi thẳng URL file bằng HTTP client rồi kiểm nội dung.

## Câu hỏi nối tiếp

- **Input file bị ẩn?** Dùng JavaScript bỏ `display:none` rồi sendKeys; đừng bấm nút giả.
- **iframe lồng iframe?** Switch từng lớp; `parentFrame()` lùi một lớp.
- **Bẫy:** dùng `Robot` hay AutoIt để chọn file. Chạy headless và trên Grid là hỏng.
