import type { Notebook } from "../types";

// Sổ tay Automation Test với Java (14/12/2026): nền tảng kiểm thử và thiết kế test case trước, rồi Selenium WebDriver,
// wait, Page Object và TestNG/JUnit 5, test flaky, CI và Grid, cuối cùng API test và chiến lược. Đúng với Selenium 4.x.
// Nội dung viết mới hoàn toàn theo góc phỏng vấn của site. Luật độ dài ở types.ts (test giữ).
const T = "automation-testing";

export const automationTesting: Notebook = {
  id: "automation-testing",
  title: { vi: "Automation Test với Java", en: "Automation Testing with Java" },
  summary: {
    vi: "Nền tảng kiểm thử, thiết kế test case, Selenium WebDriver, wait, Page Object, TestNG/JUnit 5, test flaky, CI, Grid, REST Assured.",
    en: "Testing fundamentals, test case design, Selenium WebDriver, waits, Page Objects, TestNG/JUnit 5, flaky tests, CI, Grid, REST Assured.",
  },
  priceVnd: 29_000,
  pages: [
    {
      id: "testing-basics",
      title: { vi: "Nền tảng kiểm thử", en: "Testing fundamentals" },
      topics: [T],
      blocks: [
        {
          id: "verification-validation",
          title: { vi: "Verification vs validation", en: "Verification vs validation" },
          key: {
            vi: "Verification: làm đúng cách. Validation: làm đúng thứ người dùng cần.",
            en: "Verification: built right. Validation: built the right thing.",
          },
          points: [
            { vi: "Verification gồm review tài liệu, không cần chạy.", en: "Verification includes reviews, no running needed." },
            { vi: "Validation chạy sản phẩm, đối chiếu nhu cầu thật.", en: "Validation runs the product against real needs." },
          ],
          hook: { vi: "May áo: đúng số đo là verification, khách mặc vừa là validation.", en: "Tailoring: right measurements is verification, a good fit is validation." },
        },
        {
          id: "box-testing",
          title: { vi: "Black, white, grey box", en: "Black, white, grey box" },
          key: {
            vi: "Black box theo đặc tả, white box theo code, grey box biết một phần.",
            en: "Black box follows the spec, white box the code, grey box knows some internals.",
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
          title: { vi: "Smoke, sanity, regression", en: "Smoke, sanity, regression" },
          key: {
            vi: "Smoke rộng và nông, sanity hẹp quanh bản sửa, regression rộng và sâu.",
            en: "Smoke is wide and shallow, sanity narrow around a fix, regression wide and deep.",
          },
          points: [
            { vi: "Smoke hỏng thì trả build ngay.", en: "Failed smoke: send the build back." },
            { vi: "Regression là ứng viên đầu tiên để tự động.", en: "Regression is the first thing to automate." },
          ],
        },
        {
          id: "bug-life-cycle",
          title: { vi: "Vòng đời bug", en: "Bug life cycle" },
          key: {
            vi: "New → Assigned → Fixed → Retest → Closed, còn lỗi thì Reopened.",
            en: "New → Assigned → Fixed → Retest → Closed, or Reopened if it still fails.",
          },
          points: [
            { vi: "Severity: hỏng nặng cỡ nào, tester đánh giá.", en: "Severity: how badly it breaks, set by testers." },
            { vi: "Priority: sửa trước hay sau, PO quyết.", en: "Priority: fix first or later, set by the PO." },
          ],
          art: {
            kind: "flow",
            steps: ["New", "Assigned", "Fixed", "Retest", "Closed"],
          },
        },
        {
          id: "bug-report",
          title: { vi: "Bug report tốt", en: "A good bug report" },
          key: {
            vi: "Người khác tái hiện được mà không cần hỏi lại.",
            en: "Someone else can reproduce it without asking you.",
          },
          points: [
            { vi: "Bước, dữ liệu, mong đợi và thực tế.", en: "Steps, data, expected and actual." },
            { vi: "Môi trường, build, ảnh, request ID.", en: "Environment, build, screenshot, request ID." },
            { vi: "Một bug một report.", en: "One bug per report." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Severity và priority khác nhau thế nào?", en: "Severity vs priority?" },
          a: {
            vi: "Severity là mức hỏng kỹ thuật; priority là mức gấp theo kinh doanh.",
            en: "Severity is technical impact; priority is business urgency.",
          },
          question: { topic: T, slug: "bug-life-cycle-severity-priority" },
        },
        {
          q: { vi: "Smoke khác sanity thế nào?", en: "Smoke vs sanity?" },
          a: {
            vi: "Smoke kiểm nhanh cả bản build; sanity kiểm hẹp quanh chỗ vừa sửa.",
            en: "Smoke checks the whole build quickly; sanity checks narrowly around a fix.",
          },
          question: { topic: T, slug: "smoke-sanity-regression-testing" },
        },
        {
          q: { vi: "Bug report cần những gì?", en: "What goes in a bug report?" },
          a: {
            vi: "Tiêu đề rõ, bước, dữ liệu, mong đợi và thực tế, bằng chứng.",
            en: "A clear title, steps, data, expected and actual, evidence.",
          },
          question: { topic: T, slug: "writing-good-bug-report" },
        },
      ],
      recall: [
        { vi: "Verification: đúng đặc tả. Validation: đúng nhu cầu.", en: "Verification: matches the spec. Validation: meets the need." },
        { vi: "Grey box: thao tác UI, kiểm DB và log.", en: "Grey box: act in the UI, check DB and logs." },
        { vi: "Smoke hỏng thì không chạy regression.", en: "Smoke fails: don't run regression." },
        { vi: "Tester đóng bug sau khi test lại.", en: "Testers close bugs after retesting." },
        { vi: "Severity kỹ thuật, priority kinh doanh.", en: "Severity is technical, priority is business." },
      ],
    },
    {
      id: "test-design",
      title: { vi: "Thiết kế test case", en: "Test case design" },
      topics: [T],
      blocks: [
        {
          id: "equivalence-partitioning",
          title: { vi: "Phân vùng tương đương", en: "Equivalence partitioning" },
          key: {
            vi: "Chia đầu vào thành nhóm xử lý giống nhau, mỗi nhóm thử một giá trị.",
            en: "Split inputs into groups handled alike; test one value per group.",
          },
          points: [
            { vi: "Nhớ vùng không hợp lệ: rỗng, chữ, số âm.", en: "Include invalid groups: empty, letters, negatives." },
          ],
        },
        {
          id: "boundary-values",
          title: { vi: "Giá trị biên", en: "Boundary values" },
          key: {
            vi: "Thử tại biên và sát hai bên biên: lỗi hay nằm ở đó.",
            en: "Test at and just around each boundary: bugs hide there.",
          },
          points: [],
          hook: { vi: "Lỗi kinh điển: viết > thay vì >=.", en: "The classic bug: > instead of >=." },
          art: {
            kind: "table",
            head: [{ vi: "Tuổi 18–60", en: "Age 18–60" }, { vi: "Giá trị thử", en: "Values" }],
            rows: [
              [{ vi: "Biên dưới", en: "Lower edge" }, "17, 18"],
              [{ vi: "Biên trên", en: "Upper edge" }, "60, 61"],
              [{ vi: "Giữa vùng", en: "Middle" }, "35"],
            ],
          },
        },
        {
          id: "decision-table",
          title: { vi: "Bảng quyết định", en: "Decision table" },
          key: {
            vi: "Nhiều điều kiện kết hợp: mỗi tổ hợp một ca test.",
            en: "Combined conditions: one test case per combination.",
          },
          points: [
            { vi: "2 điều kiện có 4 tổ hợp, 3 có 8.", en: "2 conditions give 4 combinations, 3 give 8." },
            { vi: "Quá nhiều: dùng pairwise để giảm số ca.", en: "Too many: use pairwise to cut cases." },
          ],
        },
        {
          id: "state-transition",
          title: { vi: "Chuyển trạng thái", en: "State transitions" },
          key: {
            vi: "Đối tượng có vòng đời: thử cả chuyển hợp lệ và bị cấm.",
            en: "Objects with a life cycle: test allowed and forbidden moves.",
          },
          points: [
            { vi: "Ví dụ cấm: huỷ đơn đã hoàn tất.", en: "Forbidden example: cancelling a completed order." },
            { vi: "Thử bấm cùng một hành động hai lần.", en: "Try the same action twice." },
          ],
          art: { kind: "flow", steps: [{ vi: "Mới", en: "New" }, { vi: "Đã trả", en: "Paid" }, { vi: "Đang giao", en: "Shipping" }, { vi: "Hoàn tất", en: "Done" }] },
        },
        {
          id: "exploratory",
          title: { vi: "Exploratory testing", en: "Exploratory testing" },
          key: {
            vi: "Vừa học, vừa thiết kế, vừa chạy test; có charter và khung giờ.",
            en: "Learn, design and run tests at once, with a charter and a timebox.",
          },
          points: [
            { vi: "Ghi lại đã thử gì, thấy gì.", en: "Note what you tried and found." },
            { vi: "Ca tìm ra bug thành test regression.", en: "Cases that found bugs become regression tests." },
          ],
        },
        {
          id: "sql-for-testers",
          title: { vi: "SQL cho tester", en: "SQL for testers" },
          key: {
            vi: "Màn hình báo thành công chưa chắc dữ liệu đúng: kiểm bằng SQL.",
            en: "A success screen doesn't prove the data is right: check with SQL.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              { code: "SELECT i.* FROM order_items i LEFT JOIN orders o ON o.id = i.order_id", note: { vi: "giữ mọi item", en: "keep every item" } },
              { code: "WHERE o.id IS NULL;", note: { vi: "item mồ côi", en: "orphan items" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Ô tuổi 18–60, thử giá trị biên nào?", en: "Age field 18–60: which boundary values?" },
          a: { vi: "17, 18, 60, 61.", en: "17, 18, 60, 61." },
          question: { topic: T, slug: "equivalence-partitioning-boundary-value" },
        },
        {
          q: { vi: "Kiểm thử chuyển trạng thái hay sót gì?", en: "What do state transition tests often miss?" },
          a: {
            vi: "Chuyển bị cấm, nơi hay có lỗi tiền bạc.",
            en: "Forbidden moves, where money bugs tend to live.",
          },
          question: { topic: T, slug: "decision-table-state-transition-testing" },
        },
        {
          q: { vi: "Tìm bản ghi mồ côi bằng SQL thế nào?", en: "How do you find orphan rows in SQL?" },
          a: { vi: "LEFT JOIN bảng cha rồi lọc cha IS NULL.", en: "LEFT JOIN the parent and filter parent IS NULL." },
          question: { topic: T, slug: "sql-for-testers-verify-data" },
        },
      ],
      recall: [
        { vi: "Mỗi vùng tương đương một giá trị.", en: "One value per equivalence group." },
        { vi: "Biên: tại biên và sát biên.", en: "Boundaries: at and just beyond the edge." },
        { vi: "Bảng quyết định: mỗi tổ hợp một ca.", en: "Decision table: one case per combination." },
        { vi: "Chuyển trạng thái bị cấm cũng là ca test.", en: "Forbidden transitions are test cases too." },
        { vi: "Exploratory có charter, không bấm bừa.", en: "Exploratory has a charter, not random clicks." },
        { vi: "INNER JOIN không bao giờ thấy bản ghi mồ côi.", en: "INNER JOIN never shows orphan rows." },
      ],
    },
    {
      id: "webdriver-locators",
      title: { vi: "WebDriver và locator", en: "WebDriver and locators" },
      topics: [T],
      blocks: [
        {
          id: "webdriver-architecture",
          title: { vi: "WebDriver chạy thế nào", en: "How WebDriver works" },
          key: {
            vi: "Mỗi lệnh là một HTTP request W3C tới driver, driver điều khiển trình duyệt.",
            en: "Each command is a W3C HTTP request to a driver that controls the browser.",
          },
          points: [
            { vi: "Selenium Manager tự tải driver từ bản 4.6.", en: "Selenium Manager fetches drivers since 4.6." },
            { vi: "Local hay Grid đều cùng giao thức.", en: "Local and Grid use the same protocol." },
          ],
          art: { kind: "flow", steps: [{ vi: "Test Java", en: "Java test" }, "chromedriver", "Chrome"] },
        },
        {
          id: "session-quit",
          title: { vi: "Session và quit", en: "Sessions and quit" },
          key: {
            vi: "new ChromeDriver() mở session; quit() đóng trình duyệt và driver.",
            en: "new ChromeDriver() opens a session; quit() closes browser and driver.",
          },
          points: [
            { vi: "close() chỉ đóng tab hiện tại.", en: "close() only closes the current tab." },
            { vi: "Quên quit: CI dần hết RAM.", en: "Forget quit: CI slowly runs out of RAM." },
          ],
        },
        {
          id: "locator-priority",
          title: { vi: "Thứ tự chọn locator", en: "Locator priority" },
          key: {
            vi: "data-testid hoặc id, rồi CSS ngắn, cuối cùng XPath tương đối.",
            en: "data-testid or id, then short CSS, last relative XPath.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["Locator", { vi: "Độ bền", en: "Stability" }],
            rows: [
              ["[data-testid='pay']", { vi: "cao", en: "high" }],
              ["form .submit", { vi: "khá", en: "fair" }],
              ["//tr[td='ORD-42']//button", { vi: "vừa", en: "medium" }],
              ["/html/body/div[2]/button", { vi: "thấp, tránh", en: "low, avoid" }],
            ],
          },
        },
        {
          id: "xpath-when",
          title: { vi: "Khi nào cần XPath", en: "When XPath is needed" },
          key: {
            vi: "Tìm theo chữ hoặc đi từ con lên cha, việc CSS không làm được.",
            en: "Finding by text or walking up to a parent, which CSS can't do.",
          },
          points: [
            { vi: "Viết ngắn, bắt đầu bằng //.", en: "Keep it short, start with //." },
            { vi: "Kiểm trong DevTools: ra đúng một phần tử.", en: "Check in DevTools: exactly one match." },
          ],
          hook: { vi: "Copy XPath từ DevTools cho XPath tuyệt đối: đừng dùng.", en: "DevTools 'copy XPath' gives an absolute path: don't use it." },
        },
      ],
      questions: [
        {
          q: { vi: "Lệnh Selenium đi tới trình duyệt thế nào?", en: "How does a Selenium command reach the browser?" },
          a: {
            vi: "HTTP request W3C tới driver, driver điều khiển trình duyệt.",
            en: "A W3C HTTP request to the driver, which controls the browser.",
          },
          question: { topic: T, slug: "selenium-webdriver-architecture-w3c" },
        },
        {
          q: { vi: "Locator nào bền nhất?", en: "Which locator is most stable?" },
          a: { vi: "data-testid do dev gắn riêng cho test.", en: "A data-testid added for tests by developers." },
          question: { topic: T, slug: "selenium-locator-strategy-stable-selectors" },
        },
      ],
      recall: [
        { vi: "Mỗi lệnh Selenium là một lượt gọi mạng.", en: "Every Selenium command is a network round trip." },
        { vi: "quit() đóng hết, close() đóng một tab.", en: "quit() closes all, close() one tab." },
        { vi: "Ưu tiên data-testid.", en: "Prefer data-testid." },
        { vi: "Không XPath tuyệt đối, không class sinh.", en: "No absolute XPath, no generated classes." },
        { vi: "Locator phải ra đúng một phần tử.", en: "A locator must match exactly one element." },
      ],
    },
    {
      id: "waits-contexts",
      title: { vi: "Wait, iframe, tab, alert", en: "Waits, iframes, tabs, alerts" },
      topics: [T],
      blocks: [
        {
          id: "wait-kinds",
          title: { vi: "Ba kiểu wait", en: "Three kinds of wait" },
          key: {
            vi: "Dùng explicit wait theo điều kiện, tắt implicit, không Thread.sleep.",
            en: "Use explicit waits on conditions, turn implicit off, no Thread.sleep.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["Wait", { vi: "Nên dùng", en: "Use it" }],
            rows: [
              ["Implicit", { vi: "không", en: "no" }],
              ["Explicit", { vi: "có, mặc định", en: "yes, default" }],
              ["Fluent", { vi: "khi cần chỉnh polling", en: "to tune polling" }],
              ["Thread.sleep", { vi: "không bao giờ", en: "never" }],
            ],
          },
        },
        {
          id: "explicit-wait",
          title: { vi: "Explicit wait", en: "Explicit wait" },
          key: {
            vi: "Chờ đúng điều kiện cần: bấm được, hiện ra, URL đổi.",
            en: "Wait for the exact condition: clickable, visible, URL changed.",
          },
          points: [
            { vi: "Có trong DOM chưa phải bấm được.", en: "Present in the DOM isn't clickable." },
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
          title: { vi: "Đừng trộn wait", en: "Don't mix waits" },
          key: {
            vi: "Implicit cộng explicit làm thời gian chờ khó đoán và test hỏng chậm.",
            en: "Implicit plus explicit makes wait times unpredictable and failures slow.",
          },
          points: [
            { vi: "Spinner che nút: chờ spinner biến mất trước.", en: "Spinner over a button: wait for it to vanish." },
          ],
        },
        {
          id: "frames-windows",
          title: { vi: "iframe và tab", en: "iframes and tabs" },
          key: {
            vi: "Một ngữ cảnh mỗi lúc: switchTo() sang, xong thì quay lại.",
            en: "One context at a time: switchTo() in, then switch back.",
          },
          points: [
            { vi: "iframe: frame(...), xong defaultContent().", en: "iframe: frame(...), then defaultContent()." },
            { vi: "Tab: getWindowHandles(), rồi window(handle).", en: "Tab: getWindowHandles(), then window(handle)." },
            { vi: "Alert: chờ alertIsPresent rồi accept().", en: "Alert: wait for alertIsPresent, then accept()." },
          ],
        },
        {
          id: "file-upload",
          title: { vi: "Upload file", en: "File upload" },
          key: {
            vi: "sendKeys đường dẫn tuyệt đối vào input file, không mở hộp chọn file.",
            en: "sendKeys an absolute path into the file input, never the OS dialog.",
          },
          points: [
            { vi: "Trên Grid cần LocalFileDetector.", en: "On Grid, add a LocalFileDetector." },
            { vi: "Robot, AutoIt hỏng khi headless.", en: "Robot or AutoIt break when headless." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Vì sao không trộn implicit và explicit wait?", en: "Why not mix implicit and explicit waits?" },
          a: {
            vi: "Hai bộ hẹn giờ chồng nhau, thời gian chờ khó đoán.",
            en: "Two timers stack, so wait times become unpredictable.",
          },
          question: { topic: T, slug: "selenium-implicit-explicit-fluent-wait" },
        },
        {
          q: { vi: "Upload chạy local được, Grid thì fail?", en: "Upload works locally but fails on Grid?" },
          a: {
            vi: "Node không thấy file trên máy test: dùng LocalFileDetector.",
            en: "The node can't see the local file: use a LocalFileDetector.",
          },
          question: { topic: T, slug: "selenium-iframe-window-alert-file-upload" },
        },
      ],
      recall: [
        { vi: "Chờ điều kiện, không chờ số giây.", en: "Wait for conditions, not seconds." },
        { vi: "Tắt implicit wait.", en: "Turn implicit waits off." },
        { vi: "Có trong DOM chưa chắc bấm được.", en: "In the DOM doesn't mean clickable." },
        { vi: "iframe: switch vào, xong defaultContent().", en: "iframe: switch in, then defaultContent()." },
        { vi: "Upload: sendKeys đường dẫn tuyệt đối.", en: "Upload: sendKeys an absolute path." },
      ],
    },
    {
      id: "framework-basics",
      title: { vi: "Page Object, TestNG, JUnit 5", en: "Page Objects, TestNG, JUnit 5" },
      topics: [T],
      blocks: [
        {
          id: "page-object",
          title: "Page Object Model",
          key: {
            vi: "Mỗi trang một class giữ locator và hành động; test đọc như kịch bản.",
            en: "One class per page holds locators and actions; tests read like scripts.",
          },
          points: [
            { vi: "Method trả về trang tiếp theo.", en: "Methods return the next page." },
            { vi: "Assert trong test, không trong Page Object.", en: "Assert in tests, not in page objects." },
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
          title: "Page Factory",
          key: {
            vi: "@FindBy tạo proxy, giấu lúc tìm phần tử; nhiều team quay về By.",
            en: "@FindBy creates proxies that hide lookups; many teams went back to By.",
          },
          points: [
            { vi: "Proxy dễ gây stale với trang React.", en: "Proxies invite stale errors on React pages." },
          ],
        },
        {
          id: "testng-junit",
          title: "TestNG vs JUnit 5",
          key: {
            vi: "Cả hai đủ dùng; chọn theo team và hệ sinh thái.",
            en: "Both are enough; pick by team and ecosystem.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", "TestNG", "JUnit 5"],
            rows: [
              [{ vi: "Nhóm", en: "Groups" }, "groups", "@Tag"],
              [{ vi: "Dữ liệu", en: "Data" }, "@DataProvider", "@ParameterizedTest"],
              [{ vi: "Song song", en: "Parallel" }, "testng.xml", "junit-platform.properties"],
            ],
          },
        },
        {
          id: "threadlocal-driver",
          title: { vi: "Driver khi chạy song song", en: "Drivers in parallel runs" },
          key: {
            vi: "WebDriver không thread-safe: mỗi thread một driver trong ThreadLocal.",
            en: "WebDriver isn't thread-safe: one driver per thread in a ThreadLocal.",
          },
          points: [
            { vi: "Quit ở after với alwaysRun = true.", en: "Quit in after with alwaysRun = true." },
          ],
        },
        {
          id: "soft-assert",
          title: { vi: "Hard và soft assert", en: "Hard and soft asserts" },
          key: {
            vi: "Hard dừng ngay; soft gom lỗi, báo ở cuối bằng assertAll().",
            en: "Hard stops at once; soft collects failures and reports at assertAll().",
          },
          points: [
            { vi: "Quên assertAll(): test luôn xanh.", en: "Forget assertAll(): the test always passes." },
            { vi: "AssertJ assertSoftly tự gọi giúp.", en: "AssertJ assertSoftly calls it for you." },
          ],
        },
        {
          id: "test-data-config",
          title: { vi: "Dữ liệu và môi trường", en: "Data and environments" },
          key: {
            vi: "Chọn môi trường bằng -Denv; mỗi test tự tạo dữ liệu riêng.",
            en: "Pick the environment with -Denv; each test creates its own data.",
          },
          points: [
            { vi: "Mật khẩu ở biến môi trường, không trong repo.", en: "Passwords in env vars, never in the repo." },
            { vi: "Email có UUID để chạy song song.", en: "UUID emails so parallel runs don't clash." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Vì sao bỏ Page Factory?", en: "Why drop Page Factory?" },
          a: {
            vi: "Proxy giấu lúc tìm phần tử, khó chờ, dễ stale.",
            en: "Proxies hide lookups, make waiting hard and invite stale errors.",
          },
          question: { topic: T, slug: "page-object-model-vs-page-factory" },
        },
        {
          q: { vi: "Chạy song song mà test giẫm nhau?", en: "Parallel tests stepping on each other?" },
          a: { vi: "ThreadLocal<WebDriver>, mỗi thread một trình duyệt.", en: "ThreadLocal<WebDriver>, one browser per thread." },
          question: { topic: T, slug: "testng-vs-junit5-automation" },
        },
        {
          q: { vi: "Soft assert mà test vẫn xanh?", en: "Soft assert but the test still passes?" },
          a: { vi: "Quên gọi assertAll() ở cuối.", en: "assertAll() was never called." },
          question: { topic: T, slug: "automation-assertions-soft-assert" },
        },
      ],
      recall: [
        { vi: "Đổi giao diện chỉ sửa một Page Object.", en: "A UI change touches one page object." },
        { vi: "Page Object trả dữ liệu, test assert.", en: "Page objects return data, tests assert." },
        { vi: "Song song: ThreadLocal, quit ở after.", en: "Parallel: ThreadLocal, quit in after." },
        { vi: "Soft assert kết thúc bằng assertAll().", en: "Soft asserts end with assertAll()." },
        { vi: "Không dùng chung tài khoản test.", en: "Never share one test account." },
      ],
    },
    {
      id: "flaky-tests",
      title: { vi: "Test flaky", en: "Flaky tests" },
      topics: [T],
      blocks: [
        {
          id: "stale-element",
          title: "StaleElementReferenceException",
          key: {
            vi: "Phần tử đã tìm không còn trong DOM vì trang vẽ lại.",
            en: "The element you found left the DOM because the page re-rendered.",
          },
          points: [
            { vi: "Giữ By, tìm lại khi dùng.", en: "Keep the By, find it when needed." },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "wait.until(ExpectedConditions.stalenessOf(oldRow));" },
              { code: "row = wait.until(visibilityOfElementLocated(FIRST_ROW));" },
            ],
          },
        },
        {
          id: "flaky-causes",
          title: { vi: "Bảy nguyên nhân", en: "Seven causes" },
          key: {
            vi: "Phần lớn flaky do chờ sai cách và dữ liệu dùng chung.",
            en: "Most flakiness comes from wrong waits and shared data.",
          },
          points: [],
          art: {
            kind: "layers",
            items: [
              { label: { vi: "Thời gian", en: "Timing" }, note: { vi: "sleep, wait sai điều kiện", en: "sleeps, wrong conditions" } },
              { label: "Locator", note: { vi: "bám bố cục, stale", en: "layout-bound, stale" } },
              { label: { vi: "Dữ liệu", en: "Data" }, note: { vi: "dùng chung, phụ thuộc thứ tự", en: "shared, order-dependent" } },
              { label: { vi: "Môi trường", en: "Environment" }, note: { vi: "CI chậm, cửa sổ nhỏ", en: "slow CI, small window" } },
            ],
          },
        },
        {
          id: "reproduce",
          title: { vi: "Tái hiện flaky", en: "Reproducing flakiness" },
          key: {
            vi: "Chạy lặp một test 20–50 lần, xem screenshot, HTML, log console.",
            en: "Run one test 20–50 times; read screenshots, HTML and console logs.",
          },
          points: [
            { vi: "Ghi tỉ lệ fail từng test.", en: "Track each test's failure rate." },
          ],
        },
        {
          id: "retry-quarantine",
          title: { vi: "Retry và cách ly", en: "Retry and quarantine" },
          key: {
            vi: "Retry tối đa một lần và ghi lại; test vượt ngưỡng thì cách ly.",
            en: "Retry at most once and record it; quarantine tests over the threshold.",
          },
          points: [
            { vi: "Test cách ly có người nhận, có hạn sửa.", en: "Quarantined tests get an owner and a deadline." },
            { vi: "Tăng timeout bừa chỉ làm suite chậm.", en: "Raising timeouts blindly just slows the suite." },
          ],
          hook: { vi: "Retry là băng dán, không phải thuốc.", en: "A retry is a bandage, not a cure." },
        },
      ],
      questions: [
        {
          q: { vi: "Vì sao gặp StaleElementReferenceException?", en: "Why a StaleElementReferenceException?" },
          a: {
            vi: "Trang vẽ lại, tham chiếu cũ hết hạn; phải tìm lại.",
            en: "The page re-rendered and the old reference expired; find it again.",
          },
          question: { topic: T, slug: "selenium-stale-element-flaky-tests" },
        },
        {
          q: { vi: "Test đỏ ngẫu nhiên vì trùng email?", en: "Random failures from duplicate emails?" },
          a: { vi: "Mỗi test tự tạo dữ liệu có hậu tố duy nhất.", en: "Each test creates data with a unique suffix." },
          question: { topic: T, slug: "automation-test-data-environment-config" },
        },
      ],
      recall: [
        { vi: "Stale là tham chiếu hết hạn.", en: "Stale means an expired reference." },
        { vi: "Flaky luôn có nguyên nhân.", en: "Flakiness always has a cause." },
        { vi: "Chạy lặp để tái hiện.", en: "Run it repeatedly to reproduce." },
        { vi: "Retry tối đa một lần, có ghi lại.", en: "Retry at most once, and record it." },
        { vi: "Cách ly có người nhận và hạn sửa.", en: "Quarantine with an owner and a deadline." },
      ],
    },
    {
      id: "ci-grid-reports",
      title: { vi: "CI, Grid và báo cáo", en: "CI, Grid and reports" },
      topics: [T],
      blocks: [
        {
          id: "headless",
          title: { vi: "Headless trên CI", en: "Headless on CI" },
          key: {
            vi: "Chạy --headless=new với cỡ cửa sổ cố định 1920x1080.",
            en: "Run --headless=new with a fixed 1920x1080 window.",
          },
          points: [
            { vi: "Cửa sổ nhỏ: trang hiện bản mobile.", en: "Small window: the page shows its mobile layout." },
          ],
          art: {
            kind: "code",
            lines: [{ code: "options.addArguments(\"--headless=new\", \"--window-size=1920,1080\");" }],
          },
        },
        {
          id: "on-failure",
          title: { vi: "Khi test fail", en: "When a test fails" },
          key: {
            vi: "Listener tự lưu screenshot, HTML trang và log console.",
            en: "A listener saves a screenshot, the page HTML and console logs.",
          },
          points: [
            { vi: "TestNG: ITestListener; JUnit 5: TestWatcher.", en: "TestNG: ITestListener; JUnit 5: TestWatcher." },
            { vi: "Upload artifact với if: failure().", en: "Upload artifacts with if: failure()." },
          ],
        },
        {
          id: "pipeline",
          title: { vi: "Chạy gì, khi nào", en: "What runs when" },
          key: {
            vi: "PR chạy smoke vài phút; ban đêm chạy regression song song.",
            en: "PRs run a few minutes of smoke; nightly runs full regression in parallel.",
          },
          points: [],
          art: { kind: "flow", steps: ["PR", "smoke", { vi: "merge", en: "merge" }, { vi: "regression đêm", en: "nightly regression" }] },
        },
        {
          id: "selenium-grid",
          title: "Selenium Grid",
          key: {
            vi: "Grid chia phiên trình duyệt cho các node; test dùng RemoteWebDriver.",
            en: "Grid hands browser sessions to nodes; tests use RemoteWebDriver.",
          },
          points: [
            { vi: "Docker: đặt shm_size 2gb cho node.", en: "Docker: set shm_size 2gb on nodes." },
            { vi: "Mỗi Chrome cần khoảng 1 CPU, 1 GB.", en: "Each Chrome needs about 1 CPU, 1 GB." },
          ],
        },
        {
          id: "allure",
          title: "Allure",
          key: {
            vi: "Báo cáo theo bước, ảnh khi fail, lịch sử để thấy flaky.",
            en: "Reports by step, screenshots on failure, history to spot flakiness.",
          },
          points: [
            { vi: "Giữ thư mục history giữa các lần chạy.", en: "Keep the history folder between runs." },
            { vi: "Failed: assert sai. Broken: exception khác.", en: "Failed: an assert. Broken: another exception." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "CI headless không thấy menu?", en: "Menu missing in headless CI?" },
          a: { vi: "Cửa sổ nhỏ; đặt --window-size=1920,1080.", en: "Small window; set --window-size=1920,1080." },
          question: { topic: T, slug: "selenium-headless-ci-github-actions" },
        },
        {
          q: { vi: "Grid trong Docker hay crash trình duyệt?", en: "Browsers crash on Grid in Docker?" },
          a: { vi: "/dev/shm quá nhỏ: shm_size 2gb.", en: "/dev/shm too small: shm_size 2gb." },
          question: { topic: T, slug: "selenium-grid-parallel-docker" },
        },
        {
          q: { vi: "Allure thấy test hay fail thế nào?", en: "How does Allure show often-failing tests?" },
          a: { vi: "Từ thư mục history của các lần chạy trước.", en: "From the history folder of previous runs." },
          question: { topic: T, slug: "allure-report-automation" },
        },
      ],
      recall: [
        { vi: "Headless luôn kèm cỡ cửa sổ.", en: "Headless always with a window size." },
        { vi: "Fail là có screenshot và log.", en: "Every failure has a screenshot and logs." },
        { vi: "PR chạy smoke, đêm chạy regression.", en: "PRs run smoke, nights run regression." },
        { vi: "Grid: RemoteWebDriver, shm_size 2gb.", en: "Grid: RemoteWebDriver, shm_size 2gb." },
        { vi: "Allure cần history để có trend.", en: "Allure needs history for trends." },
      ],
    },
    {
      id: "api-strategy",
      title: { vi: "API test và chiến lược", en: "API tests and strategy" },
      topics: [T],
      blocks: [
        {
          id: "rest-assured",
          title: "REST Assured",
          key: {
            vi: "Gọi HTTP và kiểm phản hồi theo given / when / then.",
            en: "Call HTTP and check responses with given / when / then.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              { code: "given().auth().oauth2(token).body(order)" },
              { code: ".when().post(\"/api/orders\")" },
              { code: ".then().statusCode(201).body(\"status\", equalTo(\"NEW\"));" },
            ],
          },
        },
        {
          id: "test-pyramid",
          title: { vi: "Test pyramid", en: "Test pyramid" },
          key: {
            vi: "Nhiều unit, nhiều API test, ít UI test cho luồng chính.",
            en: "Many unit tests, many API tests, few UI tests for key flows.",
          },
          points: [
            { vi: "Dùng API tạo dữ liệu cho test UI.", en: "Use the API to set up UI test data." },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "UI E2E", note: { vi: "ít, 10–60 giây", en: "few, 10–60 s" } },
              { label: "API", note: { vi: "nhiều, dưới 1 giây", en: "many, under 1 s" } },
              { label: "Unit", note: { vi: "nhiều nhất, mili giây", en: "most, milliseconds" } },
            ],
          },
        },
        {
          id: "what-to-automate",
          title: { vi: "Tự động hoá cái gì", en: "What to automate" },
          key: {
            vi: "Ca lặp nhiều, ổn định, đúng sai rõ ràng; manual cho khám phá.",
            en: "Repeated, stable, clear pass/fail cases; keep exploration manual.",
          },
          points: [
            { vi: "Chi phí gồm cả bảo trì.", en: "Cost includes maintenance." },
            { vi: "Ưu tiên theo rủi ro: tiền, quyền, dữ liệu.", en: "Prioritise by risk: money, access, data." },
          ],
        },
        {
          id: "tool-choice",
          title: { vi: "Selenium, Playwright, Cypress", en: "Selenium, Playwright, Cypress" },
          key: {
            vi: "Chọn theo ngôn ngữ team và trình duyệt cần hỗ trợ.",
            en: "Choose by team language and the browsers you must support.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Mạnh ở", en: "Strength" }],
            rows: [
              ["Selenium", { vi: "W3C, nhiều ngôn ngữ, Safari thật", en: "W3C, many languages, real Safari" }],
              ["Playwright", { vi: "tự chờ, trace, có Java", en: "auto-wait, traces, has Java" }],
              ["Cypress", { vi: "dễ dùng, chỉ JS/TS", en: "easy, JS/TS only" }],
            ],
          },
        },
        {
          id: "framework-layers",
          title: { vi: "Framework dễ bảo trì", en: "A maintainable framework" },
          key: {
            vi: "Kịch bản → page object → lõi driver, wait, config; cạnh đó API client.",
            en: "Scripts → page objects → core driver, wait, config; API client alongside.",
          },
          points: [
            { vi: "Cấm Thread.sleep bằng lint.", en: "Ban Thread.sleep with a lint rule." },
            { vi: "Đo thời gian suite và tỉ lệ flaky.", en: "Measure suite time and flaky rate." },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "30 tổ hợp giảm giá: test ở đâu?", en: "30 discount combinations: test where?" },
          a: { vi: "Qua API; UI chỉ giữ luồng chính.", en: "Through the API; the UI keeps the main flow." },
          question: { topic: T, slug: "rest-assured-api-vs-ui-tests" },
        },
        {
          q: { vi: "Ca nào tự động hoá trước?", en: "What do you automate first?" },
          a: { vi: "Ca lặp mỗi build, ổn định, rủi ro cao.", en: "Cases run every build, stable, high risk." },
          question: { topic: T, slug: "when-to-automate-vs-manual-testing" },
        },
        {
          q: { vi: "Suite không ai tin: làm gì trước?", en: "Nobody trusts the suite: what first?" },
          a: {
            vi: "Đo flaky, cách ly, đẩy kiểm logic xuống API.",
            en: "Measure flakiness, quarantine, move logic checks to the API.",
          },
          question: { topic: T, slug: "maintainable-automation-framework-design" },
        },
      ],
      recall: [
        { vi: "Logic kiểm qua API, UI giữ luồng chính.", en: "Logic via API, UI for main flows." },
        { vi: "API tạo dữ liệu cho test UI.", en: "The API sets up UI test data." },
        { vi: "Tự động thứ lặp lại và ổn định.", en: "Automate what repeats and is stable." },
        { vi: "Có bộ Selenium ổn định thì đừng viết lại.", en: "A stable Selenium suite: don't rewrite it." },
        { vi: "Đo suite bằng độ tin, không bằng số test.", en: "Judge a suite by trust, not test count." },
      ],
    },
  ],
};
