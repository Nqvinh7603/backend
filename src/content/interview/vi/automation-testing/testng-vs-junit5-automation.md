---
title: "TestNG hay JUnit 6 cho automation test? Annotation, group, data provider và chạy song song khác gì?"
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
  why: "WebDriver không thread-safe. Driver static dùng chung làm các thread bấm nhầm vào trang của nhau. ThreadLocal<WebDriver> cho mỗi thread một trình duyệt riêng, tạo ở before và quit ở after của chính thread đó."
  wrong:
    - "Hết lỗi nhưng mất luôn chạy song song, suite chậm gấp nhiều lần. Driver dùng chung vẫn còn đó."
    - "Driver static dùng chung chính là nguyên nhân: 4 thread cùng điều khiển một trình duyệt."
    - "`Thread.sleep` chỉ làm chậm. Các thread vẫn dùng chung driver nên vẫn bấm nhầm của nhau."
---

## Trả lời ngắn

Cả hai đủ dùng. TestNG có sẵn group, `@DataProvider` và chạy song song trong `testng.xml`. JUnit hợp dự án Spring vốn đã dùng nó.

| | TestNG | JUnit 5 và 6 |
|---|---|---|
| Chạy trước | `@BeforeMethod`, `@BeforeSuite` | `@BeforeEach`, `@BeforeAll` (≈ `@BeforeClass`) |
| Nhóm | `groups = "smoke"` | `@Tag("smoke")` |
| Dữ liệu | `@DataProvider` | `@ParameterizedTest` |
| Song song | `parallel="methods"` | `junit-platform.properties` |

**3 ý phải nói:**

1. Chọn theo team và hệ sinh thái.
2. Group/tag: smoke trên PR, regression ban đêm.
3. Song song thì mỗi thread một WebDriver.

## 1. Chạy một test với nhiều bộ dữ liệu bằng `@DataProvider`

TestNG gọi `badLogins()` trước, nhận về hai dòng, rồi chạy `showsError` cho từng dòng với email và câu báo lỗi tương ứng:

```java
@DataProvider(parallel = true)
public Object[][] badLogins() { return new Object[][] {{"", "Nhập email"}, {"a@b", "Email sai"}}; }

@Test(dataProvider = "badLogins", groups = "regression")
public void showsError(String email, String message) { ... }
```

Cần thêm ca thứ ba thì thêm một dòng. Bên JUnit, `@ParameterizedTest` với `@MethodSource` làm cùng việc đó. Ca này gắn group `regression` nên để chạy ban đêm, PR chỉ chạy `smoke` cho nhanh.

## 2. Chạy song song với `ThreadLocal<WebDriver>`

Bật song song lên và test này bấm vào trang của test kia. Thường là do một biến `static WebDriver` dùng chung cho cả suite, mà WebDriver không thread-safe. Cất driver trong `ThreadLocal` để mỗi thread có trình duyệt riêng:

```java
private static final ThreadLocal<WebDriver> DRIVER = new ThreadLocal<>();
@BeforeMethod public void open() { DRIVER.set(new ChromeDriver()); }
@AfterMethod(alwaysRun = true) public void close() { DRIVER.get().quit(); DRIVER.remove(); }
```

## 3. Khi nào chọn JUnit hay TestNG

Unit test đã chạy bằng JUnit thì test giao diện dùng luôn, đỡ phải bảo trì hai framework. Bản hiện tại là JUnit 6, các annotation trong bảng vẫn y nguyên.

Chọn TestNG khi bộ test UI đứng riêng một repo và cần retry có sẵn (`IRetryAnalyzer`); JUnit phải nhờ extension hoặc Maven Surefire. Dè chừng `dependsOnMethods` của TestNG: ca trước đỏ là ca sau bị bỏ qua, và khó chạy lẻ từng ca.

## Câu hỏi nối tiếp

- **`alwaysRun = true` để làm gì?** Để `@AfterMethod` vẫn chạy khi bước trước đó fail, không rò trình duyệt.
- **Retry có tốt không?** Tối đa một lần và ghi lại; retry giấu flaky nếu không theo dõi.
- **Bẫy:** Test sau dùng tài khoản do test trước tạo thì chạy tuần tự vẫn xanh. Bật song song là đỏ ngẫu nhiên, mỗi lần một chỗ.
