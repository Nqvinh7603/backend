---
title: "Unit test với JUnit 5 và Mockito: test quyết định, không test dây nối"
description: "Vì sao developer phải tự viết test, kim tự tháp test và các phản biện, test cái gì ở mức unit, AAA, JUnit 5/6 (@Nested, @ParameterizedTest, AssertJ), Mockito (mock, stub, spy, fake, verify, InOrder, ArgumentCaptor, strict stubs), inject Clock, checklist review test do AI viết và mutation testing."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [unit-test, junit, mockito, test-pyramid, mutation-testing]
---

> Cụm bài **Test trong Spring Boot**: **1. Unit test với JUnit và Mockito** · [2. Slice test và Testcontainers](/posts/test-spring-boot-slice-va-testcontainers)

Unit test tốt bắt bug logic trong vài mili giây và cho bạn dám refactor; test tệ chỉ lặp lại code và vỡ khi đổi cài đặt. Bài này nói chọn gì để test, viết bằng JUnit 5/6 và Mockito, và review test do AI sinh. Ví dụ là `UserServiceTest` thật trong lab Spring Boot 4 (6 test, đều pass).

:::summary
- Test để bắt **regression** (lỗi cũ quay lại) và để **refactor không sợ**.
- Unit test cho **quyết định** (if, tính toán, chuẩn hoá, thứ tự); **dây nối** để slice/integration test.
- Mỗi test: Arrange – Act – Assert, một hành vi, tên nói kết quả mong đợi.
- Mockito: stub để **cấp dữ liệu**, verify để **kiểm tác dụng phụ**; đừng verify mọi thứ.
- `MockitoExtension` bật strict stubs: stub không dùng làm test fail.
- Bẫy số 1: xoá logic mà test vẫn xanh; đo bằng mutation testing, không bằng % coverage.

**Hình dung:** unit test kiểm từng bánh răng trên bàn với giá đỡ giả; máy lắp xong có chạy không là việc của integration test.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  A{"Code là gì?"} -->|"Quyết định"| B["Unit test"]
  A -->|"Dây nối"| C["Slice hoặc integration test"]
  B --> D["Arrange, Act, Assert"]
  D --> E["Stub cấp dữ liệu"]
  D --> F["Verify tác dụng phụ"]
  E --> G{"Xoá logic, test đỏ?"}
  F --> G
  G -->|"Không"| H["Test vô dụng"]
  G -->|"Có"| I["Đo bằng mutation testing"]
```

::::sheet
### Vì sao tự viết test
Test tự động là lưới an toàn cho thay đổi: bắt **regression** (lỗi cũ quay lại) và cho **refactor không sợ**. Giá trị tăng theo số lần code bị sửa.

- Sửa bug A làm hỏng B: test đỏ ngay ở máy bạn
- Tên test là tài liệu sống về quy tắc nghiệp vụ
- Fix bug: viết test tái hiện (đỏ) trước, rồi sửa
- Không cần test getter/setter, code chỉ chuyển tiếp

### Test cái gì ở mức unit
Kim tự tháp test là nguyên tắc chi phí, không phải tỉ lệ bắt buộc. Unit test cho **quyết định**; **dây nối** để slice/integration test.

| Loại code | Test bằng |
| --- | --- |
| Nhánh, tính toán, chuẩn hoá | Unit test |
| Thứ tự bắt buộc (kiểm trùng → hash) | Unit test với `InOrder` |
| Mapping HTTP, query JPQL | Slice test |
| Repository chỉ gọi rồi trả | Không unit test |

### Cấu trúc AAA
Mỗi test có Arrange (chuẩn bị), Act (gọi **một** hành vi), Assert (kiểm kết quả); BDD gọi là Given–When–Then. Tên nói kết quả mong đợi.

```java
@Test
void rejectsDuplicateEmailWithoutHashingOrSaving() {
  when(users.existsByEmailIgnoreCase("an@example.dev"))
      .thenReturn(true);
  assertThatThrownBy(() -> service.create(req))
      .isInstanceOf(DuplicateResourceException.class);
  verify(users, never()).save(any());
  verifyNoInteractions(encoder);
}
```

### Stub, mock, spy, fake
**Stub** cấp dữ liệu, **mock** kiểm tác dụng phụ; query thì stub, command thì verify. `MockitoExtension` bật **strict stubs**: stub không dùng làm test đỏ.

| Loại | Mockito |
| --- | --- |
| Stub | `when(..).thenReturn(..)` |
| Mock | `verify(..)`, `never()` |
| Spy | `doReturn(..).when(spy).m()` |
| Fake | Tự viết `InMemoryUserRepository` |

### Đo sức mạnh bộ test
Coverage chỉ đo dòng **được chạy qua**, không đo **được kiểm**. Hỏi "xoá dòng này thì test nào đỏ?", và đo bằng **mutation testing** (PIT).

```mermaid
flowchart TD
  A["PIT sửa code: > thành >="] --> B["Chạy lại bộ test"]
  B --> C{"Test đỏ?"}
  C -->|"Có"| D["Mutant bị giết"]
  C -->|"Không"| E["Mutant sống: test thiếu"]
```

### Ghi nhớ
- Đừng mock value object, DTO, record, entity.
- Bọc SDK bên thứ ba sau adapter, mock interface của mình.
- Inject `Clock` để test thời gian, không gọi `Instant.now()`.
- Unit test không thấy race condition; UNIQUE constraint mới chặn.
### Điểm phỏng vấn
- Mock khác stub? → Stub cấp dữ liệu, mock kiểm tác dụng phụ.
- Coverage 85% mà bug vẫn lọt? → Đo bằng mutation testing, đọc mutant sống.
- Có mock `RestTemplate` không? → Không; bọc adapter, test adapter bằng WireMock.
### Lỗi thường gặp
- Test gương: stub, gọi, verify đúng lời gọi đó, không bắt bug nào.
- Dùng `when(spy.get(0))`: method thật chạy ngay lúc stub.
- Tắt strict stubs bằng `lenient()` thay vì xoá stub thừa.
::::

::::lab
**Nhiệm vụ:** Unit test `NotifyingTransferService` của MiniWallet (Phase 0, `wallet-core`) với repository, `Notifier` là mock và `Clock` cố định, rồi xem stub `anyString()` để lọt bug.

**Tự viết:** `NotifyingTransferService`, `NotifyingTransferServiceTest` · **Được nhờ agent:** dependency `mockito-junit-jupiter`, interface `AccountRepository`, `Notifier`, record `TransferNotice`.

1. Viết `NotifyingTransferService(AccountRepository, Notifier, Clock)`: tìm hai tài khoản, trừ, cộng, `save` cả hai, cuối cùng mới gọi `notifier.transferCompleted(...)` với `clock.instant()`.
2. Viết test thành công với `@ExtendWith(MockitoExtension.class)`, stub `find("A")`, `find("B")`, `Clock.fixed(...)`; bắt `TransferNotice` bằng `ArgumentCaptor` và so cả record.
3. Viết test thiếu tiền: `assertThrows`, rồi `verify(notifier, never())` và `verify(repo, never()).save(any())`.
4. Viết test người nhận không tồn tại: `find("X")` trả `Optional.empty()`, rồi `verifyNoInteractions(notifier)`.
5. Viết thêm một test yếu: `when(repo.find(anyString())).thenReturn(Optional.of(a), Optional.of(b))`, chỉ `verify` là notifier được gọi.

### Kết quả phải thấy
```text
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0 -- in miniwallet.core.NotifyingTransferServiceTest
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 -- in miniwallet.core.NotifyingTransferServiceAnyStubTest
```

### Thử phá
Gõ nhầm người nhận thành `accounts.find(fromId)`. Test `anyString()` vẫn xanh vì stub trả `a` rồi `b` bất kể id; test stub đúng id đỏ với `expected: <700.00 VND> but was: <1000.00 VND>` (A tự chuyển cho A), còn test thiếu tiền bị strict stubs báo `UnnecessaryStubbingException` vì không ai gọi `find("B")` nữa.

### Agent hỏi lại bạn
- Vì sao inject `Clock` thay vì gọi `Instant.now()` trong service?
- Khi nào dùng `ArgumentCaptor`, khi nào `eq(...)` hay `argThat(...)`?
- Mock `Account` hay tạo object thật? Mock thì mất gì?
::::

## 1. Vì sao developer phải tự viết test

**Ý chính:** test là lưới an toàn cho thay đổi; giá trị tăng theo số lần code bị sửa, không theo số dòng test.

| Lợi ích | Nghĩa là |
| --- | --- |
| **Regression** | Sửa A hỏng B: test đỏ ngay ở máy bạn |
| **Refactor an toàn** | Đổi bên trong, test vẫn xanh |
| **Tài liệu sống** | Tên như `rejectsDuplicateEmailWithoutHashingOrSaving` |
| **Fix bug bằng test** | Test tái hiện đỏ trước, rồi sửa |

Không đáng unit test: getter/setter, code chỉ chuyển tiếp, prototype sẽ vứt.

::::deep[Test tự động và test tay]
Mỗi lần sửa code, hàng trăm kịch bản chạy lại trong vài giây, không đợi QA. Test viết theo hành vi nên refactor không làm nó đỏ. Manual/exploratory testing vẫn cần cho UX; tự động hoá dành cho thứ lặp lại.
::::

## 2. Kim tự tháp test và phản biện

**Ý chính:** kim tự tháp là nguyên tắc chi phí, không phải tỉ lệ bắt buộc; service CRUD thì integration test chiếm nhiều hơn.

| Loại | Chạy | Bắt được gì | Giá |
| --- | --- | --- | --- |
| Unit | ms, không Spring, không DB | lỗi logic, nhánh, chuẩn hoá | rẻ, dễ debug |
| Slice / integration | trăm ms – giây | mapping JSON, validation, query, transaction, security | vừa |
| E2E | giây – phút | luồng đầu-cuối với UI/hạ tầng thật | đắt, dễ flaky |

Logic phức tạp thì unit test kỹ; "lấy từ DB, map, trả JSON" thì slice/integration test ([phần 2](/posts/test-spring-boot-slice-va-testcontainers)).

::::deep[Tỉ lệ 70/20/10, testing trophy và honeycomb]
- Kim tự tháp: nhiều unit, ít integration, rất ít E2E. Tỉ lệ 70/20/10 hay gặp là hình mẫu cho hệ thống nhiều logic.
- Với service REST chủ yếu là CRUD, phần lớn rủi ro nằm ở chỗ nối với DB và HTTP.
- **Testing trophy** (Kent C. Dodds): trọng tâm là integration, vì nó cho nhiều tự tin nhất trên mỗi giờ viết.
- **Testing honeycomb** (Spotify, cho microservice): ít unit "cô lập", nhiều test trên ranh giới service với DB thật.
::::

## 3. Test cái gì ở mức unit

**Ý chính:** chỉ unit test method có **quyết định**; câu kiểm tra: "xoá logic này thì test có đỏ không?"

| Unit test | Không unit test |
| --- | --- |
| Quy tắc nghiệp vụ (email trùng thì từ chối) | Method chỉ gọi repository rồi trả |
| Biến đổi dữ liệu (chuẩn hoá email, hash mật khẩu) | Mapping annotation |
| Thứ tự có ý nghĩa (kiểm trùng trước khi hash) | Query JPQL |
| Tính toán (giá, thuế, ngày hết hạn) | |

:::pitfall[Test gương: test lặp lại chính cài đặt]{level=mid}
Stub `repo.findById(1)` trả `user`, gọi `service.get(1)`, assert ra `user`: xanh với mọi cài đặt, không bắt bug nào. Xoá hoặc thay bằng slice test với DB thật.
:::

::::deep[Service "không có logic" và test gương]
- Câu hay gặp "service không có logic thì unit test vô nghĩa" thường kèm ví dụ `findById(id).orElseThrow(...)`. Ví dụ này thực ra **có** một nhánh (tìm thấy / không thấy), chỉ là quá đơn giản và nằm sát dây nối.
- Mock repository ở method chỉ chuyển tiếp chỉ kiểm rằng code gọi... cái nó gọi.
- Test gương thường còn verify `repo.findById(1)` được gọi đúng một lần. Nó đỏ khi bạn đổi sang `findWithRolesById` dù hành vi không đổi: tốn công bảo trì mà không bắt bug.
::::

## 4. Cấu trúc một test: AAA và cách đặt tên

**Ý chính:** Arrange – Act (đúng một hành vi) – Assert, hay Given–When–Then; tên nói hành vi và kết quả, không nói tên method.

```java
@Test
void rejectsDuplicateEmailWithoutHashingOrSaving() {
    // Arrange (Given): email đã tồn tại
    when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);

    // Act + Assert (When/Then): bị từ chối, không hash, không lưu
    assertThatThrownBy(() -> service.create(req))
            .isInstanceOf(DuplicateResourceException.class)
            .hasMessageContaining("an@example.dev");
    verify(users, never()).save(any());
    verifyNoInteractions(encoder);
}
```

- Một test, một lý do để đỏ; không `if`/vòng lặp, nhiều input thì parameterized test.
- Tên kiểu `does_X_when_Y`; `@DisplayName` khi muốn tiếng Việt trong báo cáo.

## 5. JUnit 5/6: những gì dùng hằng ngày

**Ý chính:** Spring Boot 4 kéo JUnit 6 nhưng API Jupiter giữ nguyên; assertion dùng AssertJ cho dễ đọc.

| Tính năng | Dùng khi |
| --- | --- |
| `@BeforeEach` / `@AfterEach` | tạo lại fixture (mỗi test một **instance mới**) |
| `@Nested` + `@DisplayName` | nhóm test theo method hoặc tình huống |
| `@ParameterizedTest` + `@ValueSource` / `@CsvSource` / `@MethodSource` | một quy tắc, nhiều input |
| `assertThrows` / `assertThatThrownBy` | kiểm exception và message |

```java
@ParameterizedTest
@ValueSource(strings = {"AN@EXAMPLE.DEV", "  an@example.dev  ", "An@Example.Dev"})
void normalizesEmailVariants(String email) {
    when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);
    var r = new CreateUserRequest("An", email, "plain-pass-1", null);
    assertThatThrownBy(() -> service.create(r)).isInstanceOf(DuplicateResourceException.class);
}
```

Stub chỉ khớp `"an@example.dev"`: service quên `trim()` hay `toLowerCase` thì stub trả `false` và test đỏ.

::::deep[JUnit 6 trong Spring Boot 4, AssertJ và vài tính năng ít dùng]
- `@BeforeAll` (static): khởi tạo đắt dùng chung (container, file lớn). `@Disabled`, `@Tag("slow")`: tạm tắt có lý do, chọn nhóm test để chạy.
- JUnit Jupiter cho `@Test`, vòng đời `@BeforeEach`, nhóm bằng `@Nested`, nhiều input bằng `@ParameterizedTest`; code JUnit 5 chạy trên JUnit 6 không cần sửa.
- **JUnit 6** (đi cùng Spring Boot 4): yêu cầu Java 17+, gom version các module Platform/Jupiter/Vintage về một số, dùng JSpecify cho nullness. Annotation và `Assertions` của Jupiter không đổi tên. Chỗ cần để ý khi nâng cấp: test JUnit 4 cần Vintage engine riêng (Boot không kèm từ 2.4, JUnit 6 đánh dấu nó deprecated), extension bên thứ ba cũ có thể cần bản mới.
- **AssertJ** đi kèm `spring-boot-starter-test`: `assertThat(list).extracting(User::getEmail).containsExactly(...)`, `assertThat(opt).isPresent()`, thông báo lỗi rõ hơn `assertEquals`.
- `@TestInstance(Lifecycle.PER_CLASS)`: một instance cho cả class, cho phép `@BeforeAll` không static, nhưng state rò giữa các test.
- `@RepeatedTest(100)` để dò test flaky; `@Timeout` để chặn test treo.
- `assertAll(...)` chạy hết các assert rồi báo tất cả cái hỏng, thay vì dừng ở cái đầu.
- Test `normalizesEmailVariants` vì thế thực sự kiểm việc chuẩn hoá.
::::

## 6. Mockito: mock, stub, spy, fake

**Ý chính:** stub cấp dữ liệu, mock ghi lời gọi để verify, spy bọc object thật, fake là cài đặt đơn giản bạn tự viết.

| Loại | Mục đích | Mockito |
| --- | --- | --- |
| Stub | cấp input gián tiếp | `when(repo.exists(..)).thenReturn(true)` |
| Mock | kiểm output gián tiếp (tác dụng phụ) | `verify(repo).save(..)`, `never()` |
| Spy | object thật, ghi đè vài method | `spy(realObject)`, `doReturn(..).when(spy).m()` |
| Fake | logic đơn giản nhưng hoạt động | tự viết `InMemoryUserRepository` |

Hay dùng: `verify(x, never())`, `verifyNoInteractions(encoder)` cho điều **không** được xảy ra; `InOrder` cho thứ tự (kiểm trùng → hash → lưu); `ArgumentCaptor` để assert object được lưu.

```java
ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
verify(users).save(saved.capture());
assertThat(saved.getValue().getPassword()).isEqualTo("{bcrypt}hash");
assertThat(saved.getValue().getEmail()).isEqualTo("an@example.dev");
```

:::tradeoff[ArgumentCaptor hay argThat]{level=mid}
`argThat` gọn cho một điều kiện trong `verify`/`InOrder`, nhưng khi đỏ không nói field nào sai. Captor dài hơn nhưng assert từng field rõ ràng: dùng khi kiểm nhiều field của object được lưu.
:::

:::til[MockitoExtension bật strict stubs: stub thừa làm test đỏ]{level=mid}
`when(...)` không dùng tới ném `UnnecessaryStubbingException`; thường là dấu hiệu test copy-paste hoặc code đã đổi nhánh. Chỉ dùng `lenient()` cho stub dùng chung có chủ đích.
:::

::::deep[Chi tiết Mockito, thứ không nên mock và inject Clock]
- `thenAnswer(inv -> inv.getArgument(0))`: `save` trả lại chính entity được truyền vào, như JPA. `argThat(...)` cho một điều kiện ngắn ngay trong `verify`.
- Test double là vật thay thế dependency; fake là cài đặt thật nhưng đơn giản (repository bằng `HashMap`). Mockito tạo mock/stub/spy; fake thì bạn tự viết.
- `verify(x, never())` dùng cho nhánh fail sớm: không hash, không lưu.
- `argThat(u -> !u.getPassword().equals("plain"))`: khi đỏ chỉ báo "argument không khớp". `ArgumentCaptor` assert từng field với AssertJ. Thói quen: `argThat` cho một điều kiện đơn trong kiểm thứ tự.
- Strict stubs chạy khi có `@ExtendWith(MockitoExtension.class)`. Stub gọi với tham số khác giá trị đã stub sẽ báo `PotentialStubbingProblem`. Nghe khó chịu nhưng có ích.

**Đừng mock:**

- **Value object, DTO, record, entity**: tạo thật bằng constructor. Mock `User` để stub `getEmail()` làm test dài và mong manh.
- **Thứ bạn không sở hữu** (`RestTemplate`, `JdbcTemplate`, SDK của bên thứ ba): mock nó chỉ kiểm bạn gọi API theo cách *bạn tưởng* nó hoạt động. Bọc nó sau một interface của bạn (adapter) rồi mock interface đó; còn adapter thì test bằng integration test (WireMock, Testcontainers).
- **Class đang test**: nếu phải spy chính nó để stub một method nội bộ, class đang làm quá nhiều việc.
- **Static và `final`**: Mockito 5 mock được (inline mock maker), nhưng cần tới là dấu hiệu thiết kế khó test.

**Thời gian:** code gọi `Instant.now()` trực tiếp không test được "token hết hạn sau 7 ngày". Lab inject `Clock`:

```java
@Bean Clock clock() { return Clock.systemUTC(); }       // production

// trong test
Clock fixed = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
var service = new RefreshTokenService(tokens, props, fixed);
// hết hạn? dùng Clock.offset(fixed, Duration.ofDays(8))
```

Giống vậy cho `UUID`/`SecureRandom`: inject một supplier nếu test cần giá trị cố định.
::::

## 7. Lab: UserServiceTest

**Ý chính:** `UserService.create` có ba quyết định (chuẩn hoá email, từ chối trùng trước khi hash, chỉ lưu mật khẩu đã hash); mỗi test bắt một cài đặt sai.

Code được test (Spring Boot 4.0.3, Java 21):

```java
@Transactional
public UserResponse create(CreateUserRequest req) {
    String email = req.email().trim().toLowerCase(Locale.ROOT);
    if (users.existsByEmailIgnoreCase(email)) {
        throw new DuplicateResourceException("User", "email", email);
    }
    User saved = users.save(new User(req.name().trim(), email, passwordEncoder.encode(req.password()), req.gender()));
    return UserResponse.from(saved);
}
```

| Test | Bắt được cài đặt sai nào |
| --- | --- |
| `savesNormalizedEmailAndEncodedPassword` | lưu mật khẩu thô, quên chuẩn hoá email/name |
| `checksDuplicateBeforeSaving` (InOrder) | hash trước khi kiểm trùng (tốn ~100 ms BCrypt cho request bị từ chối) |
| `rejectsDuplicateEmailWithoutHashingOrSaving` | vẫn lưu khi trùng, vẫn gọi encoder |
| `normalizesEmailVariants` ×3 | kiểm trùng phân biệt hoa thường hoặc khoảng trắng |

`mvn test`: 6 test pass trong ~0,25 giây, không khởi động Spring.

:::pitfall[Unit test không thấy race condition giữa kiểm trùng và lưu]{level=mid}
`existsByEmail` rồi `save` là check-then-act; mock không bao giờ lộ ra. Chốt chặn thật là **UNIQUE constraint**, kiểm bằng test với DB thật ([phần 2](/posts/test-spring-boot-slice-va-testcontainers)).
:::

::::deep[Toàn bộ UserServiceTest]
Test dùng `@Mock` cho `UserRepository` và `PasswordEncoder`, `@InjectMocks UserService`. Constructor injection làm việc này đơn giản: không cần Spring, không cần reflection ([IoC và DI](/posts/ioc-va-dependency-injection)).

Race condition: hai request song song đều thấy "chưa có" và cùng lưu. Việc map `DataIntegrityViolationException` sang 409 phải được kiểm bằng test với DB thật.

```java
@ExtendWith(MockitoExtension.class)   // strict stubs: an unused when(...) fails the test
class UserServiceTest {
    @Mock UserRepository users;
    @Mock PasswordEncoder encoder;
    @InjectMocks UserService service;

    CreateUserRequest req = new CreateUserRequest(" An ", "An@Example.dev", "plain-pass-1", User.Gender.FEMALE);

    @Nested
    @DisplayName("create()")
    class Create {
        @Test
        void savesNormalizedEmailAndEncodedPassword() {
            when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(false);
            when(encoder.encode("plain-pass-1")).thenReturn("{bcrypt}hash");
            when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

            var result = service.create(req);

            ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
            verify(users).save(saved.capture());
            assertThat(saved.getValue().getPassword()).isEqualTo("{bcrypt}hash");
            assertThat(saved.getValue().getEmail()).isEqualTo("an@example.dev");
            assertThat(result.name()).isEqualTo("An");
        }

        @Test
        void checksDuplicateBeforeSaving() {
            when(users.existsByEmailIgnoreCase(any())).thenReturn(false);
            when(encoder.encode(any())).thenReturn("h");
            when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

            service.create(req);

            InOrder order = inOrder(users, encoder);
            order.verify(users).existsByEmailIgnoreCase("an@example.dev");
            order.verify(encoder).encode("plain-pass-1");
            order.verify(users).save(argThat(u -> !u.getPassword().equals("plain-pass-1")));
        }

        @Test
        void rejectsDuplicateEmailWithoutHashingOrSaving() {
            when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);

            assertThatThrownBy(() -> service.create(req))
                    .isInstanceOf(DuplicateResourceException.class)
                    .hasMessageContaining("an@example.dev");
            verify(users, never()).save(any());
            verifyNoInteractions(encoder);     // BCrypt is slow: do not pay for it on a rejected request
        }

        @ParameterizedTest
        @ValueSource(strings = {"AN@EXAMPLE.DEV", "  an@example.dev  ", "An@Example.Dev"})
        void normalizesEmailVariants(String email) {
            when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);
            var r = new CreateUserRequest("An", email, "plain-pass-1", null);
            assertThatThrownBy(() -> service.create(r)).isInstanceOf(DuplicateResourceException.class);
        }
    }
}
```

Ghi chú: `@Nested` class không tĩnh nên dùng được field `users`, `req` của class ngoài. Surefire báo test này dưới tên nhóm `create()` (6 test, 0 lỗi).
::::

## 8. Review test do AI viết, coverage và mutation testing

**Ý chính:** AI hay viết test gương, chỉ happy path và verify thừa; review bằng "xoá logic thì test có đỏ không".

| Câu hỏi khi review | Kiểm gì |
| --- | --- |
| Test đỏ khi xoá/đảo dòng nào? | Không chỉ ra được thì test vô dụng |
| Mock đúng chỗ? | Chỉ dependency; không mock class đang test, record/DTO |
| Nhánh lỗi, early return? | Có `never()` / `verifyNoInteractions` |
| Dữ liệu biến đổi (hash, chuẩn hoá)? | Kiểm bằng captor/`argThat` |
| Edge case, độc lập? | null, biên, thời gian; đổi thứ tự vẫn xanh |

:::pitfall[Coverage cao không có nghĩa là test tốt]{level=mid}
Coverage đo dòng **được chạy qua**, không đo **được kiểm**: gọi `service.create(req)` không assert vẫn 100% line coverage. Dùng làm ngưỡng tối thiểu, đừng làm mục tiêu.
:::

::::deep[Mutation testing với PIT]
Checklist còn lại: edge case (null, rỗng, khoảng trắng, hoa thường, biên (0, max), thời gian dùng `Clock`); test độc lập (chạy riêng lẻ hay đổi thứ tự vẫn xanh, không phụ thuộc giờ máy, múi giờ, locale).

AI viết test nhanh và đúng cú pháp; vấn đề là sức mạnh. Hay gặp thang "70–80% là tốt" cho coverage, nhưng coverage chỉ giúp tìm chỗ chưa ai chạm. Branch coverage có ích hơn line coverage, và mutation score còn có ích hơn nữa.

Mutation testing sửa code của bạn một chút (đổi `>` thành `>=`, xoá một lời gọi method, trả `null`), mỗi bản sửa là một **mutant**, rồi chạy lại test. Test đỏ là mutant bị "giết"; test vẫn xanh là mutant "sống sót", tức có thay đổi hành vi mà bộ test không nhận ra.

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <!-- thêm pitest-junit5-plugin làm dependency của plugin -->
  <configuration>
    <targetClasses><param>dev.lab.hr.user.*</param></targetClasses>
  </configuration>
</plugin>
```

`mvn org.pitest:pitest-maven:mutationCoverage` sinh báo cáo HTML. Ví dụ với `UserService.create`: nếu không có `normalizesEmailVariants`, mutant "bỏ `toLowerCase`" sẽ sống sót dù line coverage vẫn 100%. PIT chậm (chạy test nhiều lần), nên chạy trên package có logic quan trọng hoặc theo đêm, không chạy mỗi commit. Mình chưa chạy PIT trên lab này; ví dụ mutant ở trên là suy luận từ cách test được viết.
::::

## Bài tập

1. Viết unit test cho `RefreshTokenService.rotate` trong lab bằng Mockito và một `Clock` cố định: (a) token hợp lệ thì bị thu hồi và token mới cùng family được lưu; (b) token đã thu hồi dùng lại thì cả family bị thu hồi và ném `InvalidRefreshTokenException`; (c) token hết hạn đúng tại thời điểm `expiresAt` thì bị từ chối.
2. Với mỗi test của bạn, ghi ra dòng code nào bị xoá thì test đỏ.

::::deep[Lời giải bài 1 (phác thảo)]
```java
@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {
    @Mock RefreshTokenRepository tokens;
    Clock clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
    JwtProperties props = new JwtProperties("c2VjcmV0LXNlY3JldC1zZWNyZXQtc2VjcmV0LTMyYnl0ZXMh",
            "test", Duration.ofMinutes(15), Duration.ofDays(7));
    RefreshTokenService service;
    User user = new User("A", "a@x.dev", "h", User.Gender.OTHER);

    @BeforeEach void setUp() { service = new RefreshTokenService(tokens, props, clock); }

    @Test
    void reuseOfRevokedTokenRevokesFamily() {
        var old = new RefreshToken("hash", "fam-1", user, clock.instant().plusSeconds(60));
        old.revoke(clock.instant());
        when(tokens.findByTokenHash(RefreshTokenService.sha256("raw"))).thenReturn(Optional.of(old));

        assertThatThrownBy(() -> service.rotate("raw")).hasMessageContaining("reuse");
        verify(tokens).revokeFamily("fam-1", clock.instant());
        verify(tokens, never()).save(any());
    }

    @Test
    void tokenExpiringExactlyNowIsRejected() {
        var t = new RefreshToken("hash", "fam-1", user, clock.instant());   // expiresAt == now
        when(tokens.findByTokenHash(any())).thenReturn(Optional.of(t));
        assertThatThrownBy(() -> service.rotate("raw")).hasMessageContaining("expired");
    }
}
```

Test cùng package `dev.lab.hr.auth` vì constructor của `RefreshToken` là package-private. Test (b) đỏ nếu xoá `revokeFamily`; test (c) đỏ nếu đổi `!isAfter(now)` thành `isBefore(now)`. Lời giải này viết theo code lab nhưng chưa chạy; luồng thật đã được kiểm bằng integration test ở phần 2.
::::

## Ghi nhớ

- [ ] Kim tự tháp test là nguyên tắc chi phí; service CRUD thì integration test chiếm phần lớn.
- [ ] Unit test cho quyết định, slice/integration test cho dây nối.
- [ ] Phân biệt stub, mock, spy, fake; chọn đúng `verify`, `never`, `InOrder`, captor.
- [ ] Strict stubs làm test fail khi có stub thừa.
- [ ] Không mock value object hay thư viện bên thứ ba; inject `Clock` cho thời gian.
- [ ] "Coverage 90% thì test tốt chưa?": trả lời bằng mutation testing.

Đọc thêm cho thời AI: [Đánh giá output LLM](/posts/danh-gia-output-llm), test tập vàng và LLM-as-judge khi output là văn bản tự do.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| regression | /rɪˈɡreʃ.ən/ | lỗi cũ quay lại | "Every bug fix starts with a failing test so the regression can't come back." |
| test double | /test ˈdʌb.əl/ | vật thay thế dependency | "A fake is a test double with a real but simplified implementation." |
| stub | /stʌb/ | trả dữ liệu dựng sẵn | "I stub queries and verify commands." |
| spy | /spaɪ/ | bọc object thật | "Needing a spy on the class under test is a design smell." |
| argument captor | /ˈɑːrɡ.jə.mənt ˈkæp.tɚ/ | bắt tham số được truyền | "I used an argument captor to check the saved entity had a hashed password." |
| strict stubs | /strɪkt stʌbz/ | chế độ cấm stub thừa | "Strict stubs fail the test when a stubbing is never used." |
| parameterized test | /pəˈræm.ə.tə.raɪzd test/ | test nhiều bộ input | "One parameterized test covers all the email variants." |
| mutation testing | /mjuːˈteɪ.ʃən ˈtes.tɪŋ/ | đột biến code để đo sức test | "Mutation testing tells you whether tests notice a change, coverage doesn't." |
| flaky test | /ˈfleɪ.ki test/ | test lúc xanh lúc đỏ | "Injecting a Clock removed our last flaky test." |
| test pyramid | /test ˈpɪr.ə.mɪd/ | kim tự tháp test | "The test pyramid is about cost, not a fixed ratio." |
