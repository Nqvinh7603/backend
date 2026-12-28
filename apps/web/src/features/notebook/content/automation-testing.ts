import type { Notebook } from "../types";

// Sổ tay Automation Test với Java (14/12/2026): nền tảng kiểm thử và thiết kế test case trước, rồi Selenium WebDriver,
// wait, Page Object và TestNG/JUnit 6, test flaky, CI và Grid, cuối cùng API test và chiến lược. Đúng với Selenium 4.x.
// Nội dung viết mới hoàn toàn theo góc phỏng vấn của site. Luật độ dài ở types.ts (test giữ).
const T = "automation-testing";

export const automationTesting: Notebook = {
  id: "automation-testing",
  title: { vi: "Automation Test với Java", en: "Automation Testing with Java" },
  summary: {
    vi: "Nền tảng kiểm thử, thiết kế test case, Selenium WebDriver, wait, Page Object, TestNG/JUnit 6, test flaky, CI, Grid, REST Assured.",
    en: "Testing fundamentals, test case design, Selenium WebDriver, waits, Page Objects, TestNG/JUnit 6, flaky tests, CI, Grid, REST Assured.",
  },
  priceVnd: 29_000,
  pages: [
    {
      id: "testing-basics",
      title: { vi: "Nền tảng kiểm thử phần mềm", en: "Software testing fundamentals" },
      topics: [T],
      blocks: [
        {
          id: "verification-validation",
          title: { vi: "Phân biệt verification và validation", en: "Verification vs validation" },
          key: {
            vi: "Verification kiểm sản phẩm đúng đặc tả, validation kiểm sản phẩm đúng nhu cầu người dùng.",
            en: "Verification checks the product against the spec; validation checks it against what users need.",
          },
          points: [
            { vi: "Review yêu cầu và thiết kế là verification, chưa cần chạy code.", en: "Reviewing requirements and designs is verification; no code has to run." },
            { vi: "UAT với người dùng thật là ví dụ của validation.", en: "UAT with real users is an example of validation." },
          ],
          hook: { vi: "Phần mềm đúng hết đặc tả vẫn trượt validation nếu đặc tả hiểu sai nhu cầu.", en: "Software that matches its spec still fails validation if the spec misread the need." },
        },
        {
          id: "box-testing",
          title: { vi: "Black box, white box và grey box testing", en: "Black box, white box and grey box testing" },
          key: {
            vi: "Black box dựa vào đặc tả, white box dựa vào code, grey box dùng cả hai.",
            en: "Black box testing follows the spec, white box follows the code, and grey box combines both.",
          },
          points: [],
          art: {
            kind: "table",
            head: [{ vi: "Kiểu", en: "Kind" }, { vi: "Dựa vào", en: "Based on" }],
            rows: [
              ["Black box", { vi: "đầu vào, đầu ra", en: "inputs, outputs" }],
              ["White box", { vi: "nhánh code, độ phủ", en: "code branches, coverage" }],
              ["Grey box", { vi: "UI + DB, API, log", en: "UI + DB, API, logs" }],
            ],
          },
        },
        {
          id: "smoke-sanity-regression",
          title: { vi: "Smoke, sanity và regression testing", en: "Smoke, sanity and regression testing" },
          key: {
            vi: "Smoke kiểm nhanh luồng chính, sanity kiểm quanh chỗ sửa, regression kiểm lại chức năng cũ.",
            en: "Smoke quickly checks the main flows, sanity checks around a fix, regression rechecks existing features.",
          },
          points: [
            { vi: "Smoke fail thì trả lại build, chưa chạy các test khác.", en: "If smoke fails, reject the build before running anything else." },
            { vi: "Regression lặp lại mỗi bản phát hành nên rất đáng tự động.", en: "Regression repeats every release, so it gains most from automation." },
            { vi: "Retest chạy lại đúng ca từng fail để xác nhận đã sửa.", en: "Retesting reruns the exact case that failed to confirm the fix." },
          ],
          hook: { vi: "ISTQB coi sanity là tên khác của smoke, nên hãy nói rõ cách team bạn dùng.", en: "ISTQB treats sanity as a synonym of smoke, so say how your team uses the terms." },
        },
        {
          id: "bug-life-cycle",
          title: { vi: "Vòng đời bug, severity và priority", en: "Bug life cycle, severity and priority" },
          key: {
            vi: "Dev sửa xong thì tester test lại: đạt thì đóng, còn lỗi thì mở lại.",
            en: "After the developer's fix, the tester retests: close the bug if it passes, reopen it if not.",
          },
          points: [
            { vi: "Severity là mức ảnh hưởng của lỗi, thường do tester đánh giá.", en: "Severity is the impact on the system, usually rated by the tester." },
            { vi: "Priority là thứ tự cần sửa, thường do PO quyết định.", en: "Priority is the order of fixing, usually decided by the PO." },
            { vi: "Sai logo trang chủ: severity thấp nhưng priority cao.", en: "A wrong logo on the home page: low severity, high priority." },
          ],
          art: {
            kind: "flow",
            steps: ["New", "Assigned", "Fixed", "Retest", "Closed"],
          },
        },
        {
          id: "bug-report",
          title: { vi: "Cách viết bug report", en: "How to write a bug report" },
          key: {
            vi: "Bug report tốt giúp người khác tái hiện được lỗi mà không cần hỏi lại.",
            en: "A good bug report lets someone else reproduce the bug without asking you.",
          },
          points: [
            { vi: "Ghi các bước, dữ liệu, kết quả mong đợi và thực tế.", en: "Write the steps, the data entered, the expected and the actual result." },
            { vi: "Kèm môi trường, số build, ảnh chụp và request ID.", en: "Attach the environment, build number, screenshot and request ID." },
            { vi: "Mỗi report chỉ ghi một bug để theo dõi và đóng riêng.", en: "Keep one bug per report so each can be tracked and closed alone." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Severity và priority khác nhau thế nào?", en: "What is the difference between severity and priority?" },
          a: {
            vi: "Severity là mức ảnh hưởng của lỗi tới hệ thống, còn priority là mức gấp cần sửa theo nhu cầu kinh doanh.",
            en: "Severity is how badly the bug affects the system; priority is how urgently the business needs it fixed.",
          },
          question: { topic: T, slug: "bug-life-cycle-severity-priority" },
        },
        {
          q: { vi: "Smoke khác sanity thế nào?", en: "How does smoke testing differ from sanity testing?" },
          a: {
            vi: "Smoke kiểm nhanh các luồng chính của cả bản build, còn sanity chỉ kiểm kỹ quanh chỗ vừa sửa.",
            en: "Smoke quickly checks the main flows of the whole build; sanity looks only at the area around a recent fix.",
          },
          question: { topic: T, slug: "smoke-sanity-regression-testing" },
        },
        {
          q: { vi: "Một bug report cần có những gì?", en: "What goes in a bug report?" },
          a: {
            vi: "Em ghi tiêu đề rõ, môi trường, các bước, dữ liệu, kết quả mong đợi và thực tế, rồi kèm ảnh hoặc log.",
            en: "I write a clear title, the environment, steps, data, expected and actual results, and attach a screenshot or log.",
          },
          question: { topic: T, slug: "writing-good-bug-report" },
        },
      ],
      recall: [
        { vi: "Verification theo đặc tả, validation theo nhu cầu người dùng.", en: "Verification follows the spec, validation follows user needs." },
        { vi: "Grey box: thao tác trên UI, kiểm DB và log.", en: "Grey box: act in the UI, check the DB and logs." },
        { vi: "Smoke fail thì chưa chạy regression.", en: "If smoke fails, don't run regression yet." },
        { vi: "Tester đóng bug sau khi test lại thấy đạt.", en: "Testers close a bug after the retest passes." },
        { vi: "Severity là mức ảnh hưởng, priority là mức gấp.", en: "Severity is impact, priority is urgency." },
      ],
    },
    {
      id: "test-design",
      title: { vi: "Kỹ thuật thiết kế test case", en: "Test case design techniques" },
      topics: [T],
      blocks: [
        {
          id: "equivalence-partitioning",
          title: { vi: "Phân vùng tương đương (equivalence partitioning)", en: "Equivalence partitioning" },
          key: {
            vi: "Chia đầu vào thành các nhóm xử lý giống nhau, mỗi nhóm thử một giá trị.",
            en: "Split inputs into groups the system handles alike, then test one value from each group.",
          },
          points: [
            { vi: "Chia cả nhóm không hợp lệ: để trống, nhập chữ, số âm.", en: "Include invalid groups: empty, letters, negative numbers." },
            { vi: "Mỗi ca chỉ một giá trị sai, để lỗi không che nhau.", en: "Use one invalid value per case so errors don't hide each other." },
          ],
        },
        {
          id: "boundary-values",
          title: { vi: "Phân tích giá trị biên (boundary value analysis)", en: "Boundary value analysis" },
          key: {
            vi: "Thử giá trị tại biên và sát ngoài biên, vì lỗi hay nằm ở đó.",
            en: "Test the value on each boundary and the one just outside it, because bugs cluster there.",
          },
          points: [
            { vi: "Cách ba giá trị thử thêm sát trong biên: 19 và 59.", en: "The three-value version adds the values just inside: 19 and 59." },
          ],
          hook: { vi: "Lỗi hay gặp nhất ở biên là viết `>` trong khi yêu cầu là `>=`.", en: "The most common boundary bug is writing `>` where the requirement says `>=`." },
          art: {
            kind: "table",
            head: [{ vi: "Tuổi hợp lệ 18–60", en: "Valid age 18–60" }, { vi: "Giá trị thử", en: "Values to test" }],
            rows: [
              [{ vi: "Biên dưới", en: "Lower boundary" }, "17, 18"],
              [{ vi: "Biên trên", en: "Upper boundary" }, "60, 61"],
              [{ vi: "Đại diện vùng hợp lệ", en: "One value from the valid group" }, "35"],
            ],
          },
        },
        {
          id: "decision-table",
          title: { vi: "Bảng quyết định (decision table)", en: "Decision table testing" },
          key: {
            vi: "Bảng quyết định liệt kê các tổ hợp điều kiện, mỗi tổ hợp là một ca.",
            en: "A decision table lists the combinations of conditions, and each combination becomes a test case.",
          },
          points: [
            { vi: "2 điều kiện đúng/sai có 4 tổ hợp, 3 có 8.", en: "2 true/false conditions give 4 combinations, 3 give 8." },
            { vi: "Quá nhiều tổ hợp thì dùng pairwise: phủ mọi cặp giá trị.", en: "With too many combinations, use pairwise: cover every pair of values." },
          ],
        },
        {
          id: "state-transition",
          title: { vi: "Kiểm thử chuyển trạng thái (state transition)", en: "State transition testing" },
          key: {
            vi: "Với đối tượng có trạng thái, thử cả bước chuyển hợp lệ lẫn bị cấm.",
            en: "For anything with states, test both the allowed transitions and the forbidden ones.",
          },
          points: [
            { vi: "Ví dụ bước bị cấm: huỷ đơn hàng đã hoàn tất.", en: "Example of a forbidden transition: cancelling a completed order." },
            { vi: "Gửi thanh toán hai lần để tìm lỗi trừ tiền đôi.", en: "Send the payment request twice to look for double charges." },
          ],
          art: { kind: "flow", steps: [{ vi: "Mới", en: "New" }, { vi: "Đã trả", en: "Paid" }, { vi: "Đang giao", en: "Shipping" }, { vi: "Hoàn tất", en: "Done" }] },
        },
        {
          id: "exploratory",
          title: { vi: "Kiểm thử khám phá (exploratory testing)", en: "Exploratory testing" },
          key: {
            vi: "Tester vừa tìm hiểu, vừa thiết kế, vừa chạy test trong thời gian định trước.",
            en: "The tester learns, designs and runs tests at the same time, within a set time limit.",
          },
          points: [
            { vi: "Mỗi phiên có mục tiêu viết trước, gọi là charter.", en: "The goal of each session is called a charter, written before you start." },
            { vi: "Ghi lại đã thử gì, thấy gì để người khác lặp lại.", en: "Note what you tried and saw so others can repeat it." },
            { vi: "Ca nào tìm ra bug thì thêm vào bộ regression.", en: "Add any case that found a bug to the regression suite." },
          ],
        },
        {
          id: "sql-for-testers",
          title: { vi: "Kiểm dữ liệu bằng SQL sau khi test UI", en: "Checking data with SQL after a UI test" },
          key: {
            vi: "Màn hình báo thành công chưa chắc dữ liệu đúng, nên em kiểm lại bằng SQL.",
            en: "A success screen doesn't prove the data is right, so I check it with SQL.",
          },
          points: [
            { vi: "Câu dưới tìm dòng hàng không còn đơn hàng cha.", en: "The query below finds order items whose order no longer exists." },
          ],
          hook: { vi: "Có khoá ngoại thì database tự chặn bản ghi mồ côi; thấy chúng là dấu hiệu thiếu khoá ngoại.", en: "A foreign key blocks orphan rows, so finding them suggests the constraint is missing." },
          art: {
            kind: "code",
            lines: [
              { code: "SELECT i.* FROM order_items i LEFT JOIN orders o ON o.id = i.order_id", note: { vi: "giữ mọi dòng hàng", en: "keep every item" } },
              { code: "WHERE o.id IS NULL;", note: { vi: "chỉ lấy dòng không có đơn", en: "only items without an order" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Ô tuổi nhận từ 18 đến 60, bạn thử giá trị biên nào?", en: "An age field accepts 18 to 60. Which boundary values do you test?" },
          a: {
            vi: "Em thử 17, 18, 60 và 61: 18 và 60 phải được nhận, 17 và 61 phải bị từ chối.",
            en: "I test 17, 18, 60 and 61: 18 and 60 must be accepted, 17 and 61 rejected.",
          },
          question: { topic: T, slug: "equivalence-partitioning-boundary-value" },
        },
        {
          q: { vi: "Kiểm thử chuyển trạng thái hay sót ca nào?", en: "Which cases do state transition tests often miss?" },
          a: {
            vi: "Hay sót các bước chuyển bị cấm, ví dụ huỷ đơn đã hoàn tất mà hệ thống vẫn hoàn tiền.",
            en: "The forbidden transitions, such as cancelling a completed order and still getting a refund.",
          },
          question: { topic: T, slug: "decision-table-state-transition-testing" },
        },
        {
          q: { vi: "Tìm bản ghi mồ côi bằng SQL thế nào?", en: "How do you find orphan rows in SQL?" },
          a: {
            vi: "Em LEFT JOIN từ bảng con sang bảng cha, rồi lọc những dòng có id của bảng cha IS NULL.",
            en: "I LEFT JOIN from the child table to the parent and keep the rows where the parent id IS NULL.",
          },
          question: { topic: T, slug: "sql-for-testers-verify-data" },
        },
      ],
      recall: [
        { vi: "Mỗi vùng tương đương thử một giá trị.", en: "Test one value per equivalence group." },
        { vi: "Thử tại biên và sát ngoài biên.", en: "Test on the boundary and just outside it." },
        { vi: "Bảng quyết định: mỗi tổ hợp là một ca.", en: "Decision table: each combination is one case." },
        { vi: "Bước chuyển trạng thái bị cấm cũng cần test.", en: "Forbidden transitions need tests too." },
        { vi: "Exploratory testing có charter và giới hạn thời gian.", en: "Exploratory testing has a charter and a time limit." },
        { vi: "Tìm bản ghi mồ côi: LEFT JOIN rồi IS NULL.", en: "Find orphan rows with LEFT JOIN and IS NULL." },
      ],
    },
    {
      id: "webdriver-locators",
      title: { vi: "Selenium WebDriver và locator", en: "Selenium WebDriver and locators" },
      topics: [T],
      blocks: [
        {
          id: "webdriver-architecture",
          title: { vi: "Kiến trúc Selenium WebDriver", en: "Selenium WebDriver architecture" },
          key: {
            vi: "Mỗi lệnh Selenium là một HTTP request theo chuẩn W3C gửi tới driver của trình duyệt.",
            en: "Each Selenium command is an HTTP request, in the W3C format, sent to the browser's driver.",
          },
          points: [
            { vi: "Từ bản 4.6, Selenium Manager tự tải driver khớp với trình duyệt.", en: "Since 4.6, Selenium Manager downloads the driver that matches the browser." },
            { vi: "Chạy local hay qua Grid đều dùng chung giao thức này.", en: "Local runs and Grid use this same protocol." },
            { vi: "WebDriver BiDi thêm kênh WebSocket để nghe log và network.", en: "WebDriver BiDi adds a WebSocket channel for logs and network events." },
          ],
          art: { kind: "flow", steps: [{ vi: "Test Java", en: "Java test" }, "chromedriver", "Chrome"] },
        },
        {
          id: "session-quit",
          title: { vi: "Session WebDriver, quit() và close()", en: "WebDriver sessions, quit() and close()" },
          key: {
            vi: "`new ChromeDriver()` mở một session, còn `quit()` kết thúc session và đóng cả trình duyệt.",
            en: "`new ChromeDriver()` opens a session; `quit()` ends it and closes the whole browser.",
          },
          points: [
            { vi: "`close()` chỉ đóng tab đang điều khiển.", en: "`close()` only closes the tab you are controlling." },
            { vi: "Quên `quit()` thì tiến trình Chrome còn lại chiếm RAM máy CI.", en: "Forget `quit()` and leftover Chrome processes eat the CI machine's RAM." },
            { vi: "Gọi `quit()` ở bước dọn dẹp để test fail vẫn đóng.", en: "Call `quit()` in the teardown so it runs even when a test fails." },
          ],
        },
        {
          id: "locator-priority",
          title: { vi: "Thứ tự ưu tiên khi chọn locator", en: "Which locator to choose first" },
          key: {
            vi: "Em ưu tiên data-testid hoặc id, rồi tới CSS ngắn, cuối cùng là XPath tương đối.",
            en: "I prefer data-testid or id, then a short CSS selector, and relative XPath last.",
          },
          points: [
            { vi: "Tránh id và class do framework sinh, vì chúng đổi khi build.", en: "Avoid ids and classes generated by a framework; they change between builds." },
          ],
          art: {
            kind: "table",
            head: ["Locator", { vi: "Độ bền khi UI đổi", en: "Stability when the UI changes" }],
            rows: [
              ["[data-testid='pay']", { vi: "cao", en: "high" }],
              ["form .submit", { vi: "khá", en: "fair" }],
              ["//tr[td='ORD-42']//button", { vi: "vừa", en: "medium" }],
              ["/html/body/div[2]/button", { vi: "thấp, tránh dùng", en: "low, avoid" }],
            ],
          },
        },
        {
          id: "xpath-when",
          title: { vi: "Khi nào dùng XPath thay cho CSS selector", en: "When to use XPath instead of a CSS selector" },
          key: {
            vi: "Em dùng XPath khi cần tìm phần tử theo chữ, vì CSS không làm được.",
            en: "I use XPath when I must find an element by its visible text, which CSS can't do.",
          },
          points: [
            { vi: "Tìm phần tử cha: XPath dùng `..` hoặc `ancestor::`, CSS có `:has()`.", en: "To reach a parent, XPath has `..` and `ancestor::`; CSS has `:has()`." },
            { vi: "Viết ngắn, bắt đầu bằng `//` thay vì đi từ `/html`.", en: "Keep it short and start with `//` rather than from `/html`." },
            { vi: "Thử trong DevTools trước, phải ra đúng một phần tử.", en: "Try it in DevTools first; it must match exactly one element." },
          ],
          hook: { vi: "XPath do DevTools copy thường bám vị trí như `div[2]`, chỉ cần thêm một thẻ là hỏng.", en: "XPath copied from DevTools often relies on positions like `div[2]`, so one new tag breaks it." },
        },
      ],
      questions: [
        {
          q: { vi: "Lệnh Selenium đi tới trình duyệt thế nào?", en: "How does a Selenium command reach the browser?" },
          a: {
            vi: "Thư viện Selenium gửi HTTP request theo chuẩn W3C tới driver như chromedriver, driver điều khiển trình duyệt rồi trả kết quả về.",
            en: "The Selenium library sends a W3C HTTP request to a driver such as chromedriver, which controls the browser and returns the result.",
          },
          question: { topic: T, slug: "selenium-webdriver-architecture-w3c" },
        },
        {
          q: { vi: "Locator nào bền nhất?", en: "Which locator is most stable?" },
          a: {
            vi: "Là data-testid do dev gắn riêng cho test, vì đổi giao diện hay đổi chữ không ảnh hưởng tới nó.",
            en: "A data-testid that developers add just for tests, because restyling or rewording the page doesn't touch it.",
          },
          question: { topic: T, slug: "selenium-locator-strategy-stable-selectors" },
        },
      ],
      recall: [
        { vi: "Mỗi lệnh Selenium là một HTTP request tới driver.", en: "Every Selenium command is an HTTP request to the driver." },
        { vi: "`quit()` đóng cả trình duyệt, `close()` đóng một tab.", en: "`quit()` closes the browser, `close()` closes one tab." },
        { vi: "Ưu tiên data-testid, rồi id, rồi CSS ngắn.", en: "Prefer data-testid, then id, then short CSS." },
        { vi: "Không dùng XPath tuyệt đối hay class tự sinh.", en: "Don't use absolute XPath or generated classes." },
        { vi: "Locator phải ra đúng một phần tử.", en: "A locator must match exactly one element." },
      ],
    },
    {
      id: "waits-contexts",
      title: { vi: "Wait, iframe, tab và alert trong Selenium", en: "Waits, iframes, tabs and alerts in Selenium" },
      topics: [T],
      blocks: [
        {
          id: "wait-kinds",
          title: { vi: "Implicit wait, explicit wait và fluent wait", en: "Implicit, explicit and fluent waits" },
          key: {
            vi: "Em dùng explicit wait theo điều kiện, để implicit wait bằng 0 và không dùng Thread.sleep.",
            en: "I use explicit waits on conditions, leave the implicit wait at 0 and avoid Thread.sleep.",
          },
          points: [
            { vi: "Implicit wait chỉ chờ phần tử có trong DOM.", en: "An implicit wait only waits for the element to be in the DOM." },
            { vi: "`WebDriverWait` là lớp con của `FluentWait`, mặc định kiểm mỗi 500 ms.", en: "`WebDriverWait` extends `FluentWait` and checks every 500 ms by default." },
          ],
          art: {
            kind: "table",
            head: ["Wait", { vi: "Có nên dùng", en: "Should you use it" }],
            rows: [
              ["Implicit", { vi: "không, để mặc định 0", en: "no, leave the default 0" }],
              ["Explicit", { vi: "có, cho mọi chỗ cần chờ", en: "yes, wherever you wait" }],
              ["Fluent", { vi: "khi cần chỉnh nhịp kiểm", en: "to change the polling interval" }],
              ["Thread.sleep", { vi: "không, chờ thừa hoặc thiếu", en: "no, too long or too short" }],
            ],
          },
        },
        {
          id: "explicit-wait",
          title: { vi: "Explicit wait với WebDriverWait", en: "Explicit waits with WebDriverWait" },
          key: {
            vi: "Explicit wait chờ tới khi một điều kiện cụ thể đúng, ví dụ nút bấm được.",
            en: "An explicit wait holds until a specific condition is true, such as a button being clickable.",
          },
          points: [
            { vi: "Phần tử có trong DOM có thể vẫn ẩn hoặc bị khoá.", en: "An element in the DOM may still be hidden or disabled." },
            { vi: "Hết thời gian chờ thì Selenium ném `TimeoutException`.", en: "When time runs out, Selenium throws a `TimeoutException`." },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "var wait = new WebDriverWait(driver, Duration.ofSeconds(10));" },
              { code: "wait.until(ExpectedConditions.elementToBeClickable(PAY)).click();" },
            ],
          },
        },
        {
          id: "mixing-waits",
          title: { vi: "Lỗi khi trộn implicit wait và explicit wait", en: "Problems when mixing implicit and explicit waits" },
          key: {
            vi: "Trộn implicit wait với explicit wait làm thời gian chờ khó đoán, test fail chậm.",
            en: "Mixing implicit and explicit waits makes wait times unpredictable and failures slow.",
          },
          points: [
            { vi: "Mỗi lần explicit wait tìm phần tử phải đợi cả implicit wait.", en: "Each lookup inside the explicit wait is held up by the implicit wait." },
            { vi: "Chờ phần tử biến mất cũng chậm, vì implicit vẫn cố tìm.", en: "Waiting for an element to vanish is slow too: implicit keeps looking for it." },
          ],
          hook: { vi: "Gặp `ElementClickInterceptedException` vì spinner che nút thì chờ spinner biến mất rồi mới bấm.", en: "If a spinner causes `ElementClickInterceptedException`, wait for it to disappear before clicking." },
        },
        {
          id: "frames-windows",
          title: { vi: "Chuyển sang iframe, tab và alert với switchTo()", en: "Switching to iframes, tabs and alerts with switchTo()" },
          key: {
            vi: "WebDriver chỉ thao tác trên một iframe hoặc tab mỗi lúc, muốn chuyển phải gọi switchTo().",
            en: "WebDriver works in one iframe or tab at a time, so you call switchTo() to move.",
          },
          points: [
            { vi: "iframe: gọi `frame(...)`, làm xong thì `defaultContent()` để ra ngoài.", en: "iframe: call `frame(...)`, then `defaultContent()` to get back out." },
            { vi: "Tab mới: lấy mã từ `getWindowHandles()` rồi gọi `window(handle)`.", en: "New tab: get its handle from `getWindowHandles()`, then call `window(handle)`." },
            { vi: "Alert: chờ `alertIsPresent()` rồi gọi `accept()` hoặc `dismiss()`.", en: "Alert: wait for `alertIsPresent()`, then call `accept()` or `dismiss()`." },
          ],
          hook: { vi: "Locator đúng mà vẫn `NoSuchElementException` thì kiểm xem phần tử có nằm trong iframe không.", en: "If a correct locator still gives `NoSuchElementException`, check whether the element is inside an iframe." },
        },
        {
          id: "file-upload",
          title: { vi: "Upload file bằng sendKeys()", en: "Uploading a file with sendKeys()" },
          key: {
            vi: "Em gọi sendKeys() với đường dẫn tuyệt đối vào thẻ input file, không mở hộp thoại.",
            en: "I call sendKeys() with an absolute path on the file input and never open the OS dialog.",
          },
          points: [
            { vi: "Chạy trên Grid thì đặt `LocalFileDetector` để gửi file sang node.", en: "On Grid, set a `LocalFileDetector` so the file is sent to the node." },
            { vi: "Selenium không điều khiển được hộp chọn file của hệ điều hành.", en: "Selenium can't control the operating system's file dialog." },
            { vi: "Robot và AutoIt cần màn hình thật nên hỏng khi chạy headless.", en: "Robot and AutoIt need a real display, so they fail in headless runs." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Vì sao không trộn implicit và explicit wait?", en: "Why not mix implicit and explicit waits?" },
          a: {
            vi: "Vì mỗi lần explicit wait kiểm điều kiện lại phải đợi thêm implicit wait, nên tổng thời gian chờ vượt mức mình đặt và khó đoán.",
            en: "Each check in the explicit wait also sits through the implicit wait, so the total can exceed the limit you set and is hard to predict.",
          },
          question: { topic: T, slug: "selenium-implicit-explicit-fluent-wait" },
        },
        {
          q: { vi: "Vì sao upload chạy được ở local mà fail trên Grid?", en: "Why does an upload work locally but fail on Grid?" },
          a: {
            vi: "Vì trình duyệt chạy trên node, nơi không có file của máy chạy test. Em đặt LocalFileDetector để Selenium gửi file sang node.",
            en: "The browser runs on the node, which doesn't have the test machine's file. I set a LocalFileDetector so Selenium sends it over.",
          },
          question: { topic: T, slug: "selenium-iframe-window-alert-file-upload" },
        },
      ],
      recall: [
        { vi: "Chờ theo điều kiện, không chờ số giây cố định.", en: "Wait for a condition, not a fixed number of seconds." },
        { vi: "Để implicit wait bằng 0 khi dùng explicit wait.", en: "Leave the implicit wait at 0 when using explicit waits." },
        { vi: "Phần tử có trong DOM chưa chắc bấm được.", en: "An element in the DOM may not be clickable." },
        { vi: "Xong việc trong iframe thì gọi `defaultContent()`.", en: "After working in an iframe, call `defaultContent()`." },
        { vi: "Upload: `sendKeys()` đường dẫn tuyệt đối vào input file.", en: "Upload: `sendKeys()` an absolute path to the file input." },
      ],
    },
    {
      id: "framework-basics",
      title: { vi: "Page Object Model, TestNG và JUnit 6", en: "Page Object Model, TestNG and JUnit 6" },
      topics: [T],
      blocks: [
        {
          id: "page-object",
          title: { vi: "Page Object Model (POM)", en: "Page Object Model (POM)" },
          key: {
            vi: "Mỗi trang có một class giữ locator và thao tác để test không chứa locator.",
            en: "Each page has a class holding its locators and actions, so tests contain no locators.",
          },
          points: [
            { vi: "Method chuyển trang thì trả về Page Object của trang mới.", en: "A method that navigates returns the page object of the new page." },
            { vi: "Đặt assert trong test, Page Object chỉ trả dữ liệu.", en: "Put asserts in the test; the page object only returns data." },
            { vi: "Header, menu dùng ở nhiều trang thì tách thành component riêng.", en: "Move a header or menu shared by many pages into its own component." },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "HomePage home = new LoginPage(driver).loginAs(user);", note: { vi: "test", en: "test" } },
              { code: "assertThat(home.greeting()).contains(user.name());" },
            ],
          },
        },
        {
          id: "page-factory",
          title: { vi: "Page Factory và @FindBy", en: "Page Factory and @FindBy" },
          key: {
            vi: "Page Factory tạo proxy cho @FindBy, nên khó thấy lúc nào phần tử được tìm.",
            en: "Page Factory creates proxies for @FindBy, so the code hides when each element is looked up.",
          },
          points: [
            { vi: "Mặc định proxy tìm lại phần tử mỗi lần gọi method.", en: "By default the proxy finds the element again on every method call." },
            { vi: "Bật `@CacheLookup` thì dễ gặp stale khi trang vẽ lại.", en: "With `@CacheLookup`, a re-render easily causes stale element errors." },
            { vi: "Khai báo `By` thì thấy rõ chỗ tìm và chỗ chờ.", en: "With a plain `By`, you can see where it finds and where it waits." },
          ],
        },
        {
          id: "testng-junit",
          title: { vi: "So sánh TestNG và JUnit 6", en: "TestNG vs JUnit 6" },
          key: {
            vi: "Cả hai đều đủ cho automation test, nên em chọn framework mà team đang dùng.",
            en: "Both are enough for automation testing, so I pick the one the team already uses.",
          },
          points: [
            { vi: "JUnit 6 giữ annotation của JUnit 5, cần Java 17 trở lên.", en: "JUnit 6 keeps the JUnit 5 annotations and needs Java 17 or later." },
            { vi: "TestNG có sẵn `dependsOnMethods` và `IRetryAnalyzer` để chạy lại.", en: "TestNG has `dependsOnMethods` and `IRetryAnalyzer` (reruns) built in." },
            { vi: "JUnit tạo object mới cho mỗi test, TestNG dùng chung một object.", en: "JUnit creates a new instance per test; TestNG shares one instance." },
          ],
          art: {
            kind: "table",
            head: ["", "TestNG", "JUnit 6"],
            rows: [
              [{ vi: "Chia nhóm test", en: "Grouping tests" }, "groups", "@Tag"],
              [{ vi: "Chạy với nhiều dữ liệu", en: "Running with many inputs" }, "@DataProvider", "@ParameterizedTest"],
              [{ vi: "Cấu hình song song", en: "Parallel config" }, "testng.xml", "junit-platform.properties"],
            ],
          },
        },
        {
          id: "threadlocal-driver",
          title: { vi: "ThreadLocal<WebDriver> khi chạy test song song", en: "ThreadLocal<WebDriver> for parallel tests" },
          key: {
            vi: "WebDriver không thread-safe, nên mỗi thread giữ một driver riêng trong ThreadLocal.",
            en: "WebDriver isn't thread-safe, so each thread keeps its own driver in a ThreadLocal.",
          },
          points: [
            { vi: "TestNG: `quit()` trong `@AfterMethod(alwaysRun = true)` để luôn được gọi.", en: "TestNG: `quit()` in `@AfterMethod(alwaysRun = true)` so it always runs." },
            { vi: "Sau `quit()` gọi `remove()`, vì thread pool dùng lại thread.", en: "Call `remove()` after `quit()`, because a thread pool reuses its threads." },
          ],
          hook: { vi: "Driver để `static` không có ThreadLocal thì hai test điều khiển chung một trình duyệt.", en: "With a plain `static` driver and no ThreadLocal, two tests drive the same browser." },
        },
        {
          id: "soft-assert",
          title: { vi: "Hard assert và soft assert", en: "Hard asserts and soft asserts" },
          key: {
            vi: "Hard assert dừng test ngay khi sai, soft assert gom lỗi rồi báo ở assertAll().",
            en: "A hard assert stops the test at the first failure; a soft assert collects failures until assertAll().",
          },
          points: [
            { vi: "Quên gọi `assertAll()` thì test vẫn pass dù có lỗi.", en: "Forget `assertAll()` and the test passes despite failures." },
            { vi: "`SoftAssertions.assertSoftly()` của AssertJ tự gọi `assertAll()`.", en: "AssertJ's `SoftAssertions.assertSoftly()` calls `assertAll()` for you." },
            { vi: "Dùng soft assert khi kiểm nhiều trường trên cùng màn hình.", en: "Use soft asserts to check several fields on one screen." },
          ],
        },
        {
          id: "test-data-config",
          title: { vi: "Quản lý dữ liệu test và cấu hình môi trường", en: "Managing test data and environment config" },
          key: {
            vi: "Em chọn môi trường bằng tham số -Denv=staging, và mỗi test tự tạo dữ liệu.",
            en: "I pick the environment with a parameter like -Denv=staging, and each test creates its own data.",
          },
          points: [
            { vi: "Mật khẩu để trong biến môi trường hoặc secret của CI.", en: "Keep passwords in environment variables or CI secrets." },
            { vi: "Gắn UUID vào email để test song song không trùng nhau.", en: "Put a UUID in emails so parallel tests don't collide." },
            { vi: "Tạo dữ liệu qua API nhanh hơn bấm qua giao diện.", en: "Creating data through the API is faster than clicking through the UI." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Vì sao nhiều team không dùng Page Factory nữa?", en: "Why have many teams stopped using Page Factory?" },
          a: {
            vi: "Vì proxy giấu thời điểm tìm phần tử nên khó đặt explicit wait đúng chỗ, và bật @CacheLookup thì dễ gặp lỗi stale.",
            en: "The proxy hides when an element is looked up, so explicit waits are hard to place, and @CacheLookup invites stale errors.",
          },
          question: { topic: T, slug: "page-object-model-vs-page-factory" },
        },
        {
          q: { vi: "Test chạy song song điều khiển nhầm trình duyệt của nhau thì sửa sao?", en: "Parallel tests are driving each other's browser. How do you fix it?" },
          a: {
            vi: "Em bỏ driver static dùng chung, giữ driver trong ThreadLocal<WebDriver> để mỗi thread có trình duyệt riêng, rồi quit và remove sau mỗi test.",
            en: "I drop the shared static driver, keep one browser per thread in a ThreadLocal<WebDriver>, then quit and remove it after each test.",
          },
          question: { topic: T, slug: "testng-vs-junit5-automation" },
        },
        {
          q: { vi: "Soft assert bị sai mà test vẫn pass, vì sao?", en: "A soft assert failed but the test still passes. Why?" },
          a: {
            vi: "Vì test không gọi assertAll() ở cuối, nên các lỗi đã gom không được ném ra.",
            en: "The test never called assertAll() at the end, so the collected failures were never thrown.",
          },
          question: { topic: T, slug: "automation-assertions-soft-assert" },
        },
      ],
      recall: [
        { vi: "Đổi giao diện thì chỉ sửa Page Object.", en: "When the UI changes, only the page object changes." },
        { vi: "Page Object trả dữ liệu, test mới assert.", en: "Page objects return data; tests do the asserting." },
        { vi: "Chạy song song: mỗi thread một driver trong ThreadLocal.", en: "Parallel runs: one driver per thread in a ThreadLocal." },
        { vi: "Soft assert phải kết thúc bằng `assertAll()`.", en: "Soft asserts must end with `assertAll()`." },
        { vi: "Mỗi test tạo tài khoản riêng, không dùng chung.", en: "Each test creates its own account, never a shared one." },
      ],
    },
    {
      id: "flaky-tests",
      title: { vi: "Xử lý flaky test", en: "Handling flaky tests" },
      topics: [T],
      blocks: [
        {
          id: "stale-element",
          title: { vi: "Lỗi StaleElementReferenceException", en: "StaleElementReferenceException" },
          key: {
            vi: "Lỗi này xảy ra khi phần tử đã tìm không còn trong DOM nữa.",
            en: "It happens when an element you found earlier is no longer in the DOM.",
          },
          points: [
            { vi: "Lưu `By` thay vì `WebElement`, tìm lại mỗi khi dùng.", en: "Store the `By` instead of the `WebElement` and find it each time." },
            { vi: "Bảng tải lại thì chờ dòng cũ mất rồi tìm dòng mới.", en: "When a table reloads, wait for the old row to go, then find the new one." },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "wait.until(ExpectedConditions.stalenessOf(oldRow));", note: { vi: "chờ dòng cũ rời DOM", en: "old row leaves the DOM" } },
              { code: "row = wait.until(ExpectedConditions.visibilityOfElementLocated(FIRST_ROW));", note: { vi: "tìm dòng mới", en: "find the new row" } },
            ],
          },
        },
        {
          id: "flaky-causes",
          title: { vi: "Nguyên nhân gây flaky test", en: "Causes of flaky tests" },
          key: {
            vi: "Flaky test thường do chờ sai điều kiện hoặc do nhiều test dùng chung dữ liệu.",
            en: "Flaky tests usually come from waiting on the wrong condition or from tests sharing data.",
          },
          points: [
            { vi: "Flaky test lúc pass lúc fail dù code không đổi.", en: "A flaky test passes and fails with no code change." },
            { vi: "Chỉ fail khi chạy cả bộ: nghi dữ liệu dùng chung.", en: "Fails only in the full suite: suspect shared data." },
          ],
          art: {
            kind: "layers",
            items: [
              { label: { vi: "Thời gian", en: "Timing" }, note: { vi: "dùng sleep, chờ sai điều kiện", en: "sleeps, waiting on the wrong condition" } },
              { label: "Locator", note: { vi: "phụ thuộc bố cục, ra nhiều phần tử", en: "tied to layout, matches several elements" } },
              { label: { vi: "Dữ liệu", en: "Data" }, note: { vi: "dùng chung, phụ thuộc thứ tự chạy", en: "shared, dependent on run order" } },
              { label: { vi: "Môi trường", en: "Environment" }, note: { vi: "máy CI chậm, cửa sổ nhỏ", en: "slow CI machine, small window" } },
            ],
          },
        },
        {
          id: "reproduce",
          title: { vi: "Cách tái hiện flaky test", en: "How to reproduce a flaky test" },
          key: {
            vi: "Em chạy lặp riêng test đó vài chục lần rồi so lần fail với lần pass.",
            en: "I run that one test a few dozen times and compare a failing run with a passing one.",
          },
          points: [
            { vi: "Lặp bằng `@RepeatedTest(30)` ở JUnit hoặc `invocationCount = 30` ở TestNG.", en: "Repeat with `@RepeatedTest(30)` in JUnit or `invocationCount = 30` in TestNG." },
            { vi: "Mỗi lần fail lưu ảnh màn hình, HTML và log console.", en: "On each failure, save a screenshot, the HTML and the console log." },
            { vi: "Lặp riêng không fail thì chạy cả bộ, song song như CI.", en: "If it never fails alone, run the full suite in parallel as CI does." },
          ],
        },
        {
          id: "retry-quarantine",
          title: { vi: "Retry và cách ly flaky test", en: "Retrying and quarantining flaky tests" },
          key: {
            vi: "Em chỉ retry một lần và ghi lại, test fail nhiều thì tách khỏi pipeline.",
            en: "I allow one recorded retry at most, and move tests that fail often out of the main pipeline.",
          },
          points: [
            { vi: "Test bị cách ly phải có người phụ trách và hạn sửa.", en: "A quarantined test needs an owner and a deadline." },
            { vi: "Tăng timeout khi chưa rõ nguyên nhân chỉ làm bộ test chậm.", en: "Raising timeouts without knowing the cause only slows the suite." },
          ],
          hook: { vi: "Test pass nhờ retry vẫn là flaky; lỗi thật của sản phẩm cũng có thể bị retry che mất.", en: "A test that passes on retry is still flaky, and a retry can also hide a real product bug." },
        },
      ],
      questions: [
        {
          q: { vi: "Vì sao gặp StaleElementReferenceException?", en: "Why do you get a StaleElementReferenceException?" },
          a: {
            vi: "Vì trang đã vẽ lại nên WebElement đang giữ trỏ tới phần tử không còn trong DOM. Em lưu By và tìm lại phần tử trước khi dùng.",
            en: "The page re-rendered, so the WebElement points to something no longer in the DOM. I keep the By and find the element again before using it.",
          },
          question: { topic: T, slug: "selenium-stale-element-flaky-tests" },
        },
        {
          q: { vi: "Test fail ngẫu nhiên vì trùng email thì sửa thế nào?", en: "Tests fail randomly because of duplicate emails. How do you fix it?" },
          a: {
            vi: "Em cho mỗi test tự tạo người dùng với email có UUID, nên chạy lại hay chạy song song đều không trùng.",
            en: "Each test creates its own user with a UUID in the email, so reruns and parallel runs never collide.",
          },
          question: { topic: T, slug: "automation-test-data-environment-config" },
        },
      ],
      recall: [
        { vi: "Stale: phần tử đã tìm không còn trong DOM.", en: "Stale: the element you found has left the DOM." },
        { vi: "Nghi thời gian chờ và dữ liệu dùng chung trước.", en: "Suspect waits and shared data first." },
        { vi: "Chạy lặp một test để tái hiện flaky.", en: "Repeat one test to reproduce flakiness." },
        { vi: "Retry tối đa một lần và phải ghi lại.", en: "Retry at most once, and record it." },
        { vi: "Test cách ly có người phụ trách và hạn sửa.", en: "A quarantined test has an owner and a deadline." },
      ],
    },
    {
      id: "ci-grid-reports",
      title: { vi: "Chạy Selenium trên CI, Grid và báo cáo Allure", en: "Selenium on CI, Grid and Allure reports" },
      topics: [T],
      blocks: [
        {
          id: "headless",
          title: { vi: "Chạy Chrome headless trên CI", en: "Running headless Chrome on CI" },
          key: {
            vi: "Trên CI em chạy Chrome headless và đặt cỡ cửa sổ cố định, ví dụ 1920x1080.",
            en: "On CI I run Chrome headless with a fixed window size, such as 1920x1080.",
          },
          points: [
            { vi: "Cửa sổ mặc định nhỏ, trang có thể hiện giao diện mobile.", en: "The default window is small, so the page may show its mobile layout." },
            { vi: "Headless không cần màn hình, hợp với máy CI chạy Linux.", en: "Headless needs no display, which suits Linux CI machines." },
          ],
          art: {
            kind: "code",
            lines: [{ code: "options.addArguments(\"--headless=new\", \"--window-size=1920,1080\");" }],
          },
        },
        {
          id: "on-failure",
          title: { vi: "Chụp màn hình và lưu log khi test fail", en: "Saving screenshots and logs when a test fails" },
          key: {
            vi: "Khi test fail, listener lưu ảnh màn hình, HTML và log trước khi đóng driver.",
            en: "When a test fails, a listener saves a screenshot, the HTML and console logs before the driver closes.",
          },
          points: [
            { vi: "TestNG: chụp trong `onTestFailure()` của `ITestListener`.", en: "TestNG: capture in `onTestFailure()` of `ITestListener`." },
            { vi: "JUnit 6: chụp trong `AfterTestExecutionCallback`, chạy trước `@AfterEach`.", en: "JUnit 6: capture in `AfterTestExecutionCallback`, which runs before `@AfterEach`." },
            { vi: "GitHub Actions: tải file lên ở bước có `if: failure()`.", en: "GitHub Actions: upload the files in a step with `if: failure()`." },
          ],
          hook: { vi: "`TestWatcher` của JUnit chạy sau `@AfterEach`, lúc đó driver thường đã quit nên không chụp được.", en: "JUnit's `TestWatcher` runs after `@AfterEach`, when the driver has usually quit, so the screenshot fails." },
        },
        {
          id: "pipeline",
          title: { vi: "Chạy smoke ở PR, regression ban đêm", en: "Smoke tests on PRs, regression at night" },
          key: {
            vi: "Mỗi PR chạy smoke test vài phút, còn bộ regression chạy song song ban đêm.",
            en: "Each PR runs a few minutes of smoke tests; the full regression suite runs in parallel at night.",
          },
          points: [
            { vi: "Smoke fail thì chặn merge, nên bộ này phải ổn định.", en: "A smoke failure blocks the merge, so this suite must be stable." },
            { vi: "Chia nhóm bằng `groups` của TestNG hoặc `@Tag` của JUnit.", en: "Split the suites with TestNG `groups` or JUnit `@Tag`." },
          ],
          art: { kind: "flow", steps: ["PR", "smoke", "merge", { vi: "regression ban đêm", en: "nightly regression" }] },
        },
        {
          id: "selenium-grid",
          title: { vi: "Selenium Grid và RemoteWebDriver", en: "Selenium Grid and RemoteWebDriver" },
          key: {
            vi: "Selenium Grid nhận session từ RemoteWebDriver rồi giao cho node có trình duyệt phù hợp.",
            en: "Selenium Grid takes sessions from RemoteWebDriver and assigns each to a node with a matching browser.",
          },
          points: [
            { vi: "Chạy bằng Docker thì đặt `shm_size: 2gb` cho node Chrome.", en: "In Docker, set `shm_size: 2gb` on Chrome nodes." },
            { vi: "Ước lượng mỗi Chrome cần khoảng 1 CPU và 1 GB RAM.", en: "As a rough guide, each Chrome needs about 1 CPU and 1 GB of RAM." },
            { vi: "Hết chỗ trống thì session mới xếp hàng chờ tới lượt.", en: "When no slot is free, new sessions wait in a queue." },
          ],
        },
        {
          id: "allure",
          title: { vi: "Báo cáo test với Allure Report", en: "Test reports with Allure Report" },
          key: {
            vi: "Allure hiện từng bước của test, ảnh lúc fail và lịch sử các lần chạy.",
            en: "Allure shows each test step, the screenshot on failure and results from earlier runs.",
          },
          points: [
            { vi: "Allure 2: chép `history` của báo cáo cũ vào `allure-results`.", en: "Allure 2: copy `history` from the old report into `allure-results`." },
            { vi: "Failed là assert sai, broken là test dừng vì exception khác.", en: "Failed means an assert failed; broken means another exception stopped the test." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Test headless trên CI không tìm thấy menu, vì sao?", en: "A headless CI test can't find the menu. Why?" },
          a: {
            vi: "Thường do cửa sổ mặc định nhỏ nên trang ẩn menu theo giao diện mobile. Em đặt --window-size=1920,1080 rồi xem lại ảnh chụp.",
            en: "Usually the default window is small, so the page hides the menu in its mobile layout. I set --window-size=1920,1080 and check the screenshot.",
          },
          question: { topic: T, slug: "selenium-headless-ci-github-actions" },
        },
        {
          q: { vi: "Chrome trên Grid chạy bằng Docker hay crash, vì sao?", en: "Why does Chrome often crash on a Docker Grid?" },
          a: {
            vi: "Docker mặc định chỉ cho /dev/shm 64 MB, không đủ cho Chrome. Em đặt shm_size: 2gb cho node.",
            en: "Docker gives /dev/shm only 64 MB by default, too little for Chrome. I set shm_size: 2gb on the node.",
          },
          question: { topic: T, slug: "selenium-grid-parallel-docker" },
        },
        {
          q: { vi: "Làm sao xem test nào hay fail trong Allure?", en: "How do you see which tests fail often in Allure?" },
          a: {
            vi: "Em giữ history của các lần chạy trước khi tạo báo cáo mới, nhờ vậy Allure hiện được lịch sử pass, fail của từng test.",
            en: "I keep the history of earlier runs when generating a new report, so Allure can show each test's pass and fail record.",
          },
          question: { topic: T, slug: "allure-report-automation" },
        },
      ],
      recall: [
        { vi: "Chạy headless thì luôn đặt cỡ cửa sổ.", en: "Always set a window size when running headless." },
        { vi: "Chụp màn hình trước khi driver quit.", en: "Take the screenshot before the driver quits." },
        { vi: "PR chạy smoke, ban đêm chạy regression.", en: "PRs run smoke; regression runs at night." },
        { vi: "Grid dùng RemoteWebDriver, Docker cần `shm_size: 2gb`.", en: "Grid uses RemoteWebDriver; Docker needs `shm_size: 2gb`." },
        { vi: "Allure cần history mới có biểu đồ trend.", en: "Allure needs history to draw trends." },
      ],
    },
    {
      id: "api-strategy",
      title: { vi: "API test và chiến lược automation", en: "API testing and automation strategy" },
      topics: [T],
      blocks: [
        {
          id: "rest-assured",
          title: { vi: "Test API với REST Assured", en: "API testing with REST Assured" },
          key: {
            vi: "REST Assured gửi HTTP request và kiểm response theo ba phần given, when, then.",
            en: "REST Assured sends an HTTP request and checks the response in three parts: given, when, then.",
          },
          points: [
            { vi: "Thiếu `contentType(JSON)` khi gửi body thì server dễ trả 415.", en: "Send a body without `contentType(JSON)` and the server may return 415." },
            { vi: "Test cả ca lỗi: 400 sai dữ liệu, 401 thiếu token.", en: "Test error cases too: 400 for bad data, 401 for a missing token." },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "given().auth().oauth2(token).contentType(JSON).body(order)" },
              { code: ".when().post(\"/api/orders\")" },
              { code: ".then().statusCode(201).body(\"status\", equalTo(\"NEW\"));" },
            ],
          },
        },
        {
          id: "test-pyramid",
          title: { vi: "Test pyramid: tỉ lệ unit, API và UI test", en: "Test pyramid: balancing unit, API and UI tests" },
          key: {
            vi: "Viết nhiều unit test nhất, rồi tới API test, và ít UI test cho luồng chính.",
            en: "Write mostly unit tests, then API tests, and only a few UI tests for the main flows.",
          },
          points: [
            { vi: "Test càng gần giao diện càng chậm và càng dễ flaky.", en: "The closer a test is to the UI, the slower and flakier it gets." },
            { vi: "UI test nên tạo dữ liệu qua API để chạy nhanh hơn.", en: "UI tests should create their data through the API to run faster." },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "UI E2E", note: { vi: "ít nhất, mỗi test nhiều giây", en: "fewest, many seconds each" } },
              { label: "API", note: { vi: "nhiều, thường dưới 1 giây", en: "many, usually under 1 s" } },
              { label: "Unit", note: { vi: "nhiều nhất, tính bằng mili giây", en: "most, milliseconds each" } },
            ],
          },
        },
        {
          id: "what-to-automate",
          title: { vi: "Chọn test case để tự động hoá", en: "Choosing test cases to automate" },
          key: {
            vi: "Em tự động hoá ca lặp lại nhiều, chức năng ổn định, kết quả rõ ràng.",
            en: "I automate cases that run often, cover stable features and have a clear pass or fail.",
          },
          points: [
            { vi: "Tính cả công bảo trì, không chỉ công viết test ban đầu.", en: "Count maintenance, not only the time to write the test." },
            { vi: "Làm trước phần rủi ro cao: thanh toán, phân quyền, dữ liệu.", en: "Start with high-risk areas: payment, permissions, data." },
            { vi: "Giữ manual cho exploratory, usability và chức năng đang đổi liên tục.", en: "Keep exploratory, usability and fast-changing features manual." },
          ],
        },
        {
          id: "tool-choice",
          title: { vi: "So sánh Selenium, Playwright và Cypress", en: "Selenium vs Playwright vs Cypress" },
          key: {
            vi: "Em chọn công cụ theo ngôn ngữ của team và trình duyệt cần hỗ trợ.",
            en: "I choose by the language the team uses and the browsers the product must support.",
          },
          points: [
            { vi: "Playwright chạy WebKit, gần giống nhưng chưa phải Safari thật.", en: "Playwright runs WebKit, which is close to Safari but not the real browser." },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Điểm chính", en: "Main points" }],
            rows: [
              ["Selenium", { vi: "chuẩn W3C, nhiều ngôn ngữ, chạy Safari thật", en: "W3C standard, many languages, real Safari" }],
              ["Playwright", { vi: "tự chờ phần tử, có trace, có bản Java", en: "auto-waiting, traces, has a Java version" }],
              ["Cypress", { vi: "dễ bắt đầu, chỉ viết bằng JS/TS", en: "easy to start, JS/TS only" }],
            ],
          },
        },
        {
          id: "framework-layers",
          title: { vi: "Các tầng của một automation framework", en: "Layers of an automation framework" },
          key: {
            vi: "Test gọi Page Object và API client, còn driver, wait, config nằm ở tầng lõi.",
            en: "Tests call page objects and API clients, while driver, waits and config live in a core layer.",
          },
          points: [
            { vi: "Test không gọi thẳng `driver.findElement()`, chỉ gọi Page Object.", en: "Tests never call `driver.findElement()` directly, only page objects." },
            { vi: "Chặn `Thread.sleep` bằng luật Checkstyle hoặc ArchUnit trong CI.", en: "Block `Thread.sleep` with a Checkstyle or ArchUnit rule in CI." },
            { vi: "Theo dõi thời gian chạy và tỉ lệ flaky của bộ test.", en: "Track the suite's run time and flaky rate." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Có 30 tổ hợp giảm giá, bạn test ở tầng nào?", en: "There are 30 discount combinations. At which level do you test them?" },
          a: {
            vi: "Em test 30 tổ hợp qua API hoặc unit test cho nhanh, trên UI chỉ giữ một hai ca để biết giá hiện đúng.",
            en: "I test the 30 combinations through the API or unit tests for speed, and keep one or two UI cases to check the price is shown correctly.",
          },
          question: { topic: T, slug: "rest-assured-api-vs-ui-tests" },
        },
        {
          q: { vi: "Bạn tự động hoá ca nào trước?", en: "What do you automate first?" },
          a: {
            vi: "Em chọn ca phải chạy lại ở mỗi build, chức năng đã ổn định và hỏng thì thiệt hại lớn, như đăng nhập và thanh toán.",
            en: "Cases we rerun on every build, on stable features where a failure is costly, such as login and payment.",
          },
          question: { topic: T, slug: "when-to-automate-vs-manual-testing" },
        },
        {
          q: { vi: "Bộ test hay fail sai nên không ai tin, bạn làm gì trước?", en: "The suite fails falsely so often that nobody trusts it. What do you do first?" },
          a: {
            vi: "Em đo tỉ lệ flaky từng test, cách ly những test tệ nhất để pipeline đáng tin lại, rồi sửa dần và chuyển phần kiểm logic xuống API.",
            en: "I measure each test's flaky rate, quarantine the worst so the pipeline is trustworthy again, then fix them and move logic checks to the API.",
          },
          question: { topic: T, slug: "maintainable-automation-framework-design" },
        },
      ],
      recall: [
        { vi: "Kiểm logic qua API, UI chỉ giữ luồng chính.", en: "Check logic through the API; keep the UI for main flows." },
        { vi: "Tạo dữ liệu cho UI test bằng API.", en: "Create UI test data through the API." },
        { vi: "Tự động hoá ca lặp lại nhiều và ổn định.", en: "Automate cases that repeat often and are stable." },
        { vi: "Bộ Selenium đang ổn định thì chưa cần viết lại.", en: "A stable Selenium suite doesn't need a rewrite." },
        { vi: "Theo dõi tỉ lệ flaky, đừng chỉ đếm số test.", en: "Track the flaky rate, don't just count tests." },
      ],
    },
  ],
};
