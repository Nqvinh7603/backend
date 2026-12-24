---
title: "TestNG hay JUnit 5 cho automation test? Annotation, group, data provider và chạy song song khác gì?"
level: mid
access: pro
order: 430
subtopic: framework-basics
tags: [testng, junit5, data-provider, parallel, automation-test]
posts: [lo-trinh-automation-test-java]
related: [automation-assertions-soft-assert, selenium-grid-parallel-docker, automation-test-data-environment-config]
quiz:
  question: "Chạy song song 4 thread nhưng các test bấm nhầm vào trình duyệt của nhau. Sửa thế nào?"
  options:
    - "Đặt thread-count về 1 cho an toàn"
    - "Dùng một WebDriver static chung cho cả suite"
    - "Thêm Thread.sleep giữa các test"
    - "Mỗi thread một WebDriver riêng, giữ trong ThreadLocal"
  answer: 3
  why: "WebDriver không thread-safe. Driver static dùng chung làm các thread giẫm lên nhau. ThreadLocal<WebDriver> cho mỗi thread một trình duyệt riêng, tạo ở before và quit ở after của chính thread đó."
  wrong:
    - "Hết lỗi nhưng mất luôn chạy song song, suite chậm gấp nhiều lần. Driver dùng chung vẫn còn đó."
    - "Driver static dùng chung chính là nguyên nhân: 4 thread cùng điều khiển một trình duyệt."
    - "`Thread.sleep` chỉ làm chậm. Các thread vẫn dùng chung driver nên vẫn bấm nhầm của nhau."
---

## Trả lời ngắn

Cả hai đủ dùng. **TestNG** có sẵn group, `@DataProvider`, song song trong `testng.xml`. **JUnit 5** hợp dự án Spring đã dùng JUnit.

| | TestNG | JUnit 5 |
|---|---|---|
| Chạy trước | `@BeforeMethod`, `@BeforeSuite` | `@BeforeEach`, `@BeforeAll` (≈ `@BeforeClass`) |
| Nhóm | `groups = "smoke"` | `@Tag("smoke")` |
| Dữ liệu | `@DataProvider` | `@ParameterizedTest` |
| Song song | `parallel="methods"` | `junit-platform.properties` |

**3 ý phải nói:**

1. Chọn theo team và hệ sinh thái.
2. Group/tag: smoke trên PR, regression ban đêm.
3. Song song thì mỗi thread một WebDriver.

## 1. Data provider

Như một công thức nấu thử với nhiều bộ nguyên liệu.

```java
@DataProvider(parallel = true)
public Object[][] badLogins() { return new Object[][] {{"", "Nhập email"}, {"a@b", "Email sai"}}; }

@Test(dataProvider = "badLogins", groups = "regression")
public void showsError(String email, String message) { ... }
```

## 2. Chạy song song an toàn

```java
private static final ThreadLocal<WebDriver> DRIVER = new ThreadLocal<>();
@BeforeMethod public void open() { DRIVER.set(new ChromeDriver()); }
@AfterMethod(alwaysRun = true) public void close() { DRIVER.get().quit(); DRIVER.remove(); }
```

## 3. Khác biệt đáng nhắc

- TestNG có `dependsOnMethods`; dùng nhiều thì test dính nhau, khó chạy lẻ.
- `IRetryAnalyzer` của TestNG; JUnit cần extension hoặc retry ở Maven Surefire.

## Câu hỏi nối tiếp

- **`alwaysRun = true` để làm gì?** Để `@AfterMethod` vẫn chạy khi test fail, không rò trình duyệt.
- **Retry có tốt không?** Tối đa một lần và ghi lại; retry giấu flaky nếu không theo dõi.
- **Bẫy:** test phụ thuộc thứ tự chạy. Bật song song là vỡ ngẫu nhiên.
