---
title: "Page Object Model là gì? Page Factory khác gì và còn nên dùng không?"
level: mid
access: pro
order: 420
subtopic: framework-basics
tags: [page-object-model, page-factory, selenium, test-design]
posts: [lo-trinh-automation-test-java]
related: [selenium-locator-strategy-stable-selectors, selenium-stale-element-flaky-tests, maintainable-automation-framework-design]
quiz:
  question: "Vì sao nhiều team bỏ @FindBy của Page Factory, quay về By + explicit wait?"
  options:
    - "Proxy của Page Factory giấu thời điểm tìm phần tử, khó gắn explicit wait"
    - "Page Factory chỉ chạy được với Firefox"
    - "@FindBy không hỗ trợ CSS selector"
    - "Page Factory bị xoá khỏi Selenium 4"
  answer: 0
  why: "PageFactory.initElements tạo proxy, phần tử được tìm lại mỗi lần gọi method. Thời điểm tìm bị giấu, khó gắn explicit wait đúng chỗ; bật @CacheLookup thì dính StaleElementReferenceException khi trang vẽ lại. Giữ By và tìm khi cần thì rõ ràng hơn."
  wrong:
    - "Page Factory chạy với mọi trình duyệt có WebDriver, không riêng Firefox."
    - "`@FindBy` có `css`, cùng với `id`, `xpath`, `name` và các kiểu khác."
    - "Selenium 4 cho Java vẫn còn `PageFactory`. Team bỏ nó vì khó kiểm soát thời điểm tìm phần tử."
---

## Trả lời ngắn

Page Object Model gom locator và thao tác của một trang vào một class, test chỉ gọi `loginAs(user)`. Page Factory khai phần tử bằng `@FindBy`; code mới nên dùng `By`.

```mermaid
flowchart LR
  T["Test: đọc như kịch bản"] --> P["LoginPage<br/>locator + hành động"]
  P --> D["WebDriver"]
  P -->|"trả về"| H["HomePage"]
```

**3 ý phải nói:**

1. Đổi giao diện chỉ sửa một class.
2. Page Object trả dữ liệu, test mới assert.
3. Giữ `By`, tìm phần tử lúc cần.

## 1. Viết page object cho trang đăng nhập

Test đăng nhập gọi `loginPage.loginAs(user)` rồi nhận về `HomePage`. Ô email tìm bằng gì, bấm nút nào, test không cần biết:

```java
public class LoginPage extends BasePage {   // BasePage: driver, type(), click()
  private static final By EMAIL = By.cssSelector("[data-testid='email']");
  private static final By PASSWORD = By.cssSelector("[data-testid='password']");
  private static final By SUBMIT = By.cssSelector("[data-testid='login-submit']");
  public HomePage loginAs(User u) {
    type(EMAIL, u.email()); type(PASSWORD, u.password()); click(SUBMIT);
    return new HomePage(driver);
  }
}
```

Dev đổi `data-testid` của nút thì bạn sửa hằng `SUBMIT`, mọi test đăng nhập giữ nguyên.

## 2. Page Factory tạo proxy cho `@FindBy` thế nào

Với Page Factory, bạn khai `@FindBy(css = "...") WebElement submit` rồi gọi `PageFactory.initElements`. Biến `submit` lúc này giữ một proxy, mỗi lần gọi `submit.click()` nó mới đi tìm phần tử. Bước tìm không hiện ra trong code nên khó biết phải đặt explicit wait ở đâu.

Thêm `@CacheLookup` thì proxy giữ luôn phần tử tìm được lần đầu. Trang React dựng lại nút đó một lần là gặp `StaleElementReferenceException`.

Selenium 4 vẫn còn Page Factory, nên suite cũ đang chạy ổn thì chưa cần gỡ.

## 3. Tách header dùng chung thành component object

Chép locator của header vào từng page object thì đổi header lại phải sửa khắp nơi. Tách nó thành component object, `HomePage` và `CartPage` cùng giữ một `HeaderComponent`. Bảng và hộp thoại dùng chung cũng làm như vậy.

## Câu hỏi nối tiếp

- **Method trả về gì?** Trang tiếp theo nếu thao tác chuyển trang, để test viết liền một mạch.
- **Có nên có class cha `BasePage`?** Có, cho click, type, chờ. Logic nghiệp vụ thì để chỗ khác.
- **Bẫy:** Đặt assert trong Page Object thì test sau cần kiểm điều khác sẽ phải thêm tham số hoặc chép method. Trả dữ liệu ra, để từng test tự assert.
