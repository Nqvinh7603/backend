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

**Page Object Model**: mỗi trang là một class giữ **locator** và **hành động**; test chỉ gọi `loginAs(user)`. **Page Factory** khởi tạo phần tử bằng `@FindBy`; nhiều team đã bỏ.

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

## 1. Page Object gọn

Như điều khiển TV: bạn bấm "kênh 5", không cần biết mạch bên trong.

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

## 2. Page Factory có vấn đề gì?

`@FindBy` + `PageFactory.initElements` tạo **proxy**: phần tử được tìm lại mỗi lần gọi, thời điểm tìm bị giấu. Khó chờ đúng lúc; thêm `@CacheLookup` thì dễ lỗi stale với trang React. `By` + explicit wait rõ hơn.

## 3. Trang lớn thì sao?

Tách **component object** cho phần lặp lại: header, bảng, hộp thoại. Trang ghép từ các component.

## Câu hỏi nối tiếp

- **Method trả về gì?** Trang tiếp theo, để test viết liền một mạch.
- **Có nên class cha `BasePage`?** Có, cho click, type, chờ; đừng nhồi logic nghiệp vụ vào đó.
- **Bẫy:** assert trong Page Object. Một trang dùng cho nhiều test, mỗi test cần kiểm điều khác nhau.
