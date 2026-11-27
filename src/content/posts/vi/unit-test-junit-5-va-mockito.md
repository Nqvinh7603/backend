---
title: "Unit test khi AI viết test giúp bạn: test quyết định, không test dây nối (JUnit và Mockito)"
description: "AI sinh được hàng chục test xanh trong vài giây; câu hỏi là test có đỏ khi logic sai không. Test cái gì ở mức unit, AAA, JUnit 5/6, Mockito (stub, mock, spy, fake, strict stubs, ArgumentCaptor), inject Clock, cách duyệt test AI viết và đo bằng mutation testing thay vì coverage."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [unit-test, junit, mockito, test-pyramid, mutation-testing]
---

> Cụm bài **Test trong Spring Boot**: **1. Unit test với JUnit và Mockito** · [2. Slice test và Testcontainers](/posts/test-spring-boot-slice-va-testcontainers)

:::summary
```mermaid
flowchart TD
  A{"Code là gì?"} -->|"Quyết định"| B["Unit test"]
  A -->|"Dây nối"| C["Slice hoặc integration test"]
  B --> G{"Xoá logic, test đỏ?"}
  G -->|"Không"| H["Test vô dụng"]
  G -->|"Có"| I["Giữ, đo bằng mutation testing"]
```

- Test có giá trị khi nó **đỏ lúc hành vi sai**; test xanh với mọi cài đặt là test vô dụng.
- Unit test cho **quyết định** (nhánh, tính toán, chuẩn hoá, thứ tự); **dây nối** để slice/integration test.
- Stub để **cấp dữ liệu**, verify để **kiểm tác dụng phụ**; không mock value object hay thư viện bên thứ ba.
- Coverage đo dòng được chạy qua, không đo được kiểm; mutation testing (PIT) mới đo sức bộ test.
- AI viết test nhanh nhưng hay viết test gương, thiếu giá trị biên; người duyệt hỏi "xoá dòng này thì test nào đỏ".

**Đọc tiếp nếu:** team bạn để AI sinh test, coverage cao mà bug vẫn lọt.
:::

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

## 1. Vấn đề thật

AI sinh 40 test cho `DiscountService`, coverage 92%, CI xanh. Tuần sau một PR đổi `>=` thành `>` ở ngưỡng giảm giá 500.000 đ; không test nào đỏ. Khách mua đúng 500.000 đ mất giảm giá suốt hai tuần. Test chỉ thử 100.000 và 1.000.000, và verify đúng lời gọi mà code đang có.

## 2. Vì sao test xanh vẫn để lọt bug

**Ý chính:** một test chỉ bắt được bug nếu có ít nhất một cài đặt sai làm nó đỏ. Test lặp lại cài đặt, hoặc không chạm giá trị biên, xanh với cả code đúng lẫn code sai.

```mermaid
flowchart LR
  M["Đổi >= thành >"] --> T["Chạy lại bộ test"]
  T --> R{"Có test đỏ?"}
  R -->|"Có"| K["Bug bị bắt"]
  R -->|"Không"| L["Bug lọt production"]
```

| Kiểu test yếu | Vì sao vẫn xanh | Dấu hiệu khi đọc |
| --- | --- | --- |
| Test gương (mirror) | stub `findById`, gọi, assert ra đúng thứ đã stub | không có nhánh hay phép tính nào được kiểm |
| Thiếu giá trị biên | chỉ thử giá trị xa ngưỡng | không có 499.999, 500.000 |
| Stub quá rộng | `any()` khớp mọi tham số, kể cả id sai | `anyString()`, `any()` khắp nơi |
| Verify thay assert | kiểm "đã gọi", không kiểm kết quả | `verify(...)` mà không `assertThat` |
| Mock value object | test kiểm mock, không kiểm logic | `mock(Money.class)` |

Không riêng Java: Jest, `unittest.mock` của Python hay gomock của Go đều cho phép viết đúng các test này. AI học từ code có sẵn, nên nó viết chúng rất nhanh.

## 3. Mô hình tư duy

**Ý chính:** chọn loại test theo chỗ có rủi ro; với mỗi test, nêu được một dòng code mà xoá đi thì nó đỏ.

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Unit test (không Spring) | nhánh nghiệp vụ, tính giá, chuẩn hoá, thứ tự bắt buộc | method chỉ gọi repository rồi trả |
| Slice / integration test | mapping JSON, query JPQL, transaction, UNIQUE constraint | logic thuần, đã unit test |
| Mock (Mockito) | dependency bạn sở hữu: repository, `Notifier` | value object, DTO, record, class đang test |
| Fake tự viết | nhiều test cần repository có trạng thái | chỉ cần trả một giá trị |
| `verify` / `never()` | tác dụng phụ là kết quả: lưu, gửi mail, không hash | query: assert kết quả thay vì verify |
| Mutation testing (PIT) | package có logic quan trọng, chạy theo đêm | mỗi commit trên cả repo (quá chậm) |
| Ngưỡng coverage | sàn tối thiểu, tìm chỗ chưa ai chạm | mục tiêu để đánh giá chất lượng |

## 4. Trong Java

**Ý chính:** AAA, một hành vi mỗi test, stub đúng giá trị cụ thể, assert kết quả và cả điều **không** được xảy ra.

```java
@ExtendWith(MockitoExtension.class)                   // strict stubs: stub thừa làm test đỏ
class UserServiceTest {
    @Mock UserRepository users;
    @Mock PasswordEncoder encoder;
    @InjectMocks UserService service;

    @Test
    void rejectsDuplicateEmailWithoutHashingOrSaving() {
        when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);   // Arrange

        assertThatThrownBy(() -> service.create(req))                             // Act + Assert
                .isInstanceOf(DuplicateResourceException.class);
        verify(users, never()).save(any());
        verifyNoInteractions(encoder);                    // BCrypt chậm: không hash cho request bị từ chối
    }

    @ParameterizedTest
    @ValueSource(strings = {"AN@EXAMPLE.DEV", "  an@example.dev  ", "An@Example.Dev"})
    void normalizesEmailVariants(String email) {
        when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);  // chỉ khớp email đã chuẩn hoá
        var r = new CreateUserRequest("An", email, "plain-pass-1", null);
        assertThatThrownBy(() -> service.create(r)).isInstanceOf(DuplicateResourceException.class);
    }
}
```

Spring Boot 4 kéo JUnit 6 và Mockito 5; API Jupiter giữ nguyên nên code JUnit 5 chạy không cần sửa. Ngôn ngữ khác: Go viết table-driven test và fake bằng interface; Jest có `jest.fn()` và `toHaveBeenCalledWith`; C# dùng xUnit với Moq hoặc NSubstitute.

::::deep[Vì sao developer phải tự viết test]
Test là lưới an toàn cho thay đổi; giá trị tăng theo số lần code bị sửa, không theo số dòng test.

| Lợi ích | Nghĩa là |
| --- | --- |
| **Regression** | Sửa A hỏng B: test đỏ ngay ở máy bạn |
| **Refactor an toàn** | Đổi bên trong, test vẫn xanh |
| **Tài liệu sống** | Tên như `rejectsDuplicateEmailWithoutHashingOrSaving` |
| **Fix bug bằng test** | Test tái hiện đỏ trước, rồi sửa |

Không đáng unit test: getter/setter, code chỉ chuyển tiếp, prototype sẽ vứt.

Mỗi lần sửa code, hàng trăm kịch bản chạy lại trong vài giây, không đợi QA. Test viết theo hành vi nên refactor không làm nó đỏ. Manual/exploratory testing vẫn cần cho UX; tự động hoá dành cho thứ lặp lại.
::::

::::deep[Kim tự tháp test và phản biện]
Kim tự tháp là nguyên tắc chi phí, không phải tỉ lệ bắt buộc; service CRUD thì integration test chiếm nhiều hơn.

| Loại | Chạy | Bắt được gì | Giá |
| --- | --- | --- | --- |
| Unit | ms, không Spring, không DB | lỗi logic, nhánh, chuẩn hoá | rẻ, dễ debug |
| Slice / integration | trăm ms – giây | mapping JSON, validation, query, transaction, security | vừa |
| E2E | giây – phút | luồng đầu-cuối với UI/hạ tầng thật | đắt, dễ flaky |

Logic phức tạp thì unit test kỹ; "lấy từ DB, map, trả JSON" thì slice/integration test ([phần 2](/posts/test-spring-boot-slice-va-testcontainers)).

- Kim tự tháp: nhiều unit, ít integration, rất ít E2E. Tỉ lệ 70/20/10 hay gặp là hình mẫu cho hệ thống nhiều logic.
- Với service REST chủ yếu là CRUD, phần lớn rủi ro nằm ở chỗ nối với DB và HTTP.
- **Testing trophy** (Kent C. Dodds): trọng tâm là integration, vì nó cho nhiều tự tin nhất trên mỗi giờ viết.
- **Testing honeycomb** (Spotify, cho microservice): ít unit "cô lập", nhiều test trên ranh giới service với DB thật.
::::

::::deep[Test cái gì ở mức unit, và test gương]
Chỉ unit test method có **quyết định**; câu kiểm tra: "xoá logic này thì test có đỏ không?"

| Unit test | Không unit test |
| --- | --- |
| Quy tắc nghiệp vụ (email trùng thì từ chối) | Method chỉ gọi repository rồi trả |
| Biến đổi dữ liệu (chuẩn hoá email, hash mật khẩu) | Mapping annotation |
| Thứ tự có ý nghĩa (kiểm trùng trước khi hash) | Query JPQL |
| Tính toán (giá, thuế, ngày hết hạn) | |

:::pitfall[Test gương: test lặp lại chính cài đặt]{level=mid}
Stub `repo.findById(1)` trả `user`, gọi `service.get(1)`, assert ra `user`: xanh với mọi cài đặt, không bắt bug nào. Xoá hoặc thay bằng slice test với DB thật.
:::

- Câu hay gặp "service không có logic thì unit test vô nghĩa" thường kèm ví dụ `findById(id).orElseThrow(...)`. Ví dụ này thực ra **có** một nhánh (tìm thấy / không thấy), chỉ là quá đơn giản và nằm sát dây nối.
- Mock repository ở method chỉ chuyển tiếp chỉ kiểm rằng code gọi... cái nó gọi.
- Test gương thường còn verify `repo.findById(1)` được gọi đúng một lần. Nó đỏ khi bạn đổi sang `findWithRolesById` dù hành vi không đổi: tốn công bảo trì mà không bắt bug.
::::

::::deep[Cấu trúc một test: AAA và cách đặt tên]
Arrange – Act (đúng một hành vi) – Assert, hay Given–When–Then; tên nói hành vi và kết quả, không nói tên method.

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
::::

::::deep[JUnit 5/6: những gì dùng hằng ngày]
Spring Boot 4 kéo JUnit 6 nhưng API Jupiter giữ nguyên; assertion dùng AssertJ cho dễ đọc.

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

- `@BeforeAll` (static): khởi tạo đắt dùng chung (container, file lớn). `@Disabled`, `@Tag("slow")`: tạm tắt có lý do, chọn nhóm test để chạy.
- JUnit Jupiter cho `@Test`, vòng đời `@BeforeEach`, nhóm bằng `@Nested`, nhiều input bằng `@ParameterizedTest`; code JUnit 5 chạy trên JUnit 6 không cần sửa.
- **JUnit 6** (đi cùng Spring Boot 4): yêu cầu Java 17+, gom version các module Platform/Jupiter/Vintage về một số, dùng JSpecify cho nullness. Annotation và `Assertions` của Jupiter không đổi tên. Chỗ cần để ý khi nâng cấp: test JUnit 4 cần Vintage engine riêng (Boot không kèm từ 2.4, JUnit 6 đánh dấu nó deprecated), extension bên thứ ba cũ có thể cần bản mới.
- **AssertJ** đi kèm `spring-boot-starter-test`: `assertThat(list).extracting(User::getEmail).containsExactly(...)`, `assertThat(opt).isPresent()`, thông báo lỗi rõ hơn `assertEquals`.
- `@TestInstance(Lifecycle.PER_CLASS)`: một instance cho cả class, cho phép `@BeforeAll` không static, nhưng state rò giữa các test.
- `@RepeatedTest(100)` để dò test flaky; `@Timeout` để chặn test treo.
- `assertAll(...)` chạy hết các assert rồi báo tất cả cái hỏng, thay vì dừng ở cái đầu.
- Test `normalizesEmailVariants` vì thế thực sự kiểm việc chuẩn hoá.
::::

::::deep[Mockito: mock, stub, spy, fake, thứ không nên mock, inject Clock]
Stub cấp dữ liệu, mock ghi lời gọi để verify, spy bọc object thật, fake là cài đặt đơn giản bạn tự viết.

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

::::deep[Lab: UserServiceTest đầy đủ]
`UserService.create` có ba quyết định (chuẩn hoá email, từ chối trùng trước khi hash, chỉ lưu mật khẩu đã hash); mỗi test bắt một cài đặt sai.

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

::::deep[Review test do AI viết, coverage và mutation testing với PIT]
AI hay viết test gương, chỉ happy path và verify thừa; review bằng "xoá logic thì test có đỏ không".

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

::::deep[Bài thực hành: unit test RefreshTokenService.rotate]
1. Viết unit test cho `RefreshTokenService.rotate` trong lab bằng Mockito và một `Clock` cố định: (a) token hợp lệ thì bị thu hồi và token mới cùng family được lưu; (b) token đã thu hồi dùng lại thì cả family bị thu hồi và ném `InvalidRefreshTokenException`; (c) token hết hạn đúng tại thời điểm `expiresAt` thì bị từ chối.
2. Với mỗi test của bạn, ghi ra dòng code nào bị xoá thì test đỏ.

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

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [JUnit 6.0.0 release notes](https://docs.junit.org/6.0.0/release-notes/) (30/9/2025): cần Java 17+, Platform/Jupiter/Vintage chung một số version, dùng JSpecify, Vintage engine bị deprecated.
- [Spring Boot 4.0 dependency versions](https://docs.spring.io/spring-boot/4.0/appendix/dependency-versions/coordinates.html): Boot 4.0 quản lý `junit-jupiter` 6.0.x và `mockito-core` 5.x.
- [Mockito 5.0.0](https://github.com/mockito/mockito/releases/tag/v5.0.0): mock maker mặc định chuyển sang inline (mock được `final`, static).
- [Spring Boot 4.0 Migration Guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide): bỏ `@MockBean` và `@SpyBean`; dùng [`@MockitoBean`, `@MockitoSpyBean`](https://docs.spring.io/spring-framework/reference/testing/annotations/integration-spring/annotation-mockitobean.html) của Spring Framework (có từ 6.2).
::::

## 5. Làm việc với AI

**Ý chính:** để AI viết phần gõ phím của test; bạn giữ phần quyết định: test cái gì, giá trị biên nào, và test có đỏ khi logic sai không.

**Giao cho AI:** liệt kê nhánh và giá trị biên của một method, viết khung test AAA và dữ liệu test, chuyển `@MockBean` cũ sang `@MockitoBean`, đọc báo cáo PIT và đề xuất test cho mutant còn sống.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi test chỉ ra được một dòng mà xoá hay đảo thì test đỏ; thử tay hoặc chạy PIT.
- [ ] Có giá trị biên (ngưỡng, ngưỡng trừ một, 0, rỗng, null), không chỉ giá trị "đẹp".
- [ ] Stub dùng giá trị cụ thể; `any()` chỉ ở chỗ thật sự không quan trọng.
- [ ] Không `mock(...)` record, DTO, entity hay class đang test; không `lenient()` để tắt strict stubs.
- [ ] Thời gian qua `Clock` inject; không `Instant.now()` hay `Thread.sleep` trong test.
- [ ] Không còn `@MockBean`/`@SpyBean` (đã bỏ ở Spring Boot 4).

Duyệt cả PR do agent mở (rủi ro, cổng kiểm tự động): [Duyệt code AI viết](/posts/duyet-code-ai-viet).

**Prompt mẫu:**

```text
Viết unit test JUnit 6 + Mockito cho DiscountService.isEligible (Java 21).
Trước khi viết: liệt kê mọi nhánh và giá trị biên (ngưỡng 500_000: 499_999, 500_000, 500_001, 0, âm).
Stub bằng giá trị cụ thể, không any(); không mock record hay DTO.
Với mỗi test, ghi một dòng: "đỏ nếu <thay đổi nào trong code>".
Không sửa code production.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm mutant sống trong test AI viết, chọn loại test, đọc test flaky.

### Bài 1: Duyệt test "đã cover 100%"

AI viết test cho `boolean isEligible(long amount) { return amount >= 500_000; }` và báo "line và branch coverage 100%". Mutant nào sống sót? Thêm đúng test cần thêm.

```java
@Test void smallOrderIsNotEligible() { assertThat(service.isEligible(100_000)).isFalse(); }
@Test void largeOrderIsEligible()    { assertThat(service.isEligible(1_000_000)).isTrue(); }
```

::::deep[Lời giải Bài 1]
Mutant "đổi `>=` thành `>`" (conditional boundary của PIT) sống: cả `100_000` lẫn `1_000_000` cho cùng kết quả với hai bản. Coverage 100% vì cả hai nhánh đều được chạy, nhưng ngưỡng chưa bao giờ bị chạm.

Thêm test ở đúng biên:

```java
@ParameterizedTest
@CsvSource({"499999, false", "500000, true"})
void eligibilityStartsExactlyAtThreshold(long amount, boolean expected) {
    assertThat(service.isEligible(amount)).isEqualTo(expected);
}
```

`500000, true` giết mutant `>`; `499999, false` giết mutant đổi ngưỡng thành `>= 499_999`. Hằng `500_000` nên là một hằng số có tên dùng chung cho code và test.
::::

### Bài 2: Chọn loại test

`CourseService.findActiveCourses(teacherId)` chỉ gọi `courses.findByTeacherIdAndStatusOrderByCreatedAtDesc(teacherId, ACTIVE)` rồi map sang DTO. AI đề xuất: (A) unit test với repository mock, verify method được gọi với đúng tham số; (B) `@DataJpaTest` với Testcontainers PostgreSQL, chèn dữ liệu thật rồi kiểm kết quả. Chọn, nêu lý do, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **B**. Rủi ro nằm ở query sinh từ tên method (lọc đúng status, đúng thứ tự) và mapping, đều là dây nối; test (A) là test gương, xanh cả khi tên method lọc sai cột.

Đổi sang **A** khi service có quyết định thật: ví dụ ẩn khoá học chưa duyệt với học viên nhưng hiện với admin, hay tính giá theo ưu đãi. Khi đó unit test phần quyết định, còn query vẫn để slice test ([phần 2](/posts/test-spring-boot-slice-va-testcontainers)).
::::

### Bài 3: Đọc sự cố

`RefreshTokenServiceTest.tokenExpiresAfterSevenDays` đỏ khoảng 1 lần trên 50 lần chạy ở CI, chạy lại thì xanh. Log: `expected: false but was: true`. Service gọi `Instant.now()` để so với `expiresAt`; test tạo token bằng `Instant.now().plus(Duration.ofDays(7))` rồi gọi service. Chẩn đoán, việc làm ngay, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** test và service đọc đồng hồ ở hai thời điểm khác nhau; khi máy CI chậm hay GC dừng giữa chừng, khoảng cách đủ làm phép so sánh ở biên ra kết quả ngược. Test phụ thuộc giờ máy là flaky.

**Ngay:** đánh dấu test bằng ticket, không thêm `@RepeatedTest` hay retry để "xanh".

**Sửa gốc:** inject `Clock` vào service (`Clock.systemUTC()` ở production), test dùng `Clock.fixed(...)` và `Clock.offset(fixed, Duration.ofDays(8))` để đi qua biên một cách xác định; thêm test đúng tại `expiresAt`. Dò thêm flaky bằng `@RepeatedTest(100)` trước khi merge.
::::

## Ghi nhớ

- [ ] Kim tự tháp test là nguyên tắc chi phí; service CRUD thì integration test chiếm phần lớn.
- [ ] Unit test cho quyết định, slice/integration test cho dây nối.
- [ ] Phân biệt stub, mock, spy, fake; chọn đúng `verify`, `never`, `InOrder`, captor.
- [ ] Strict stubs làm test fail khi có stub thừa.
- [ ] Không mock value object hay thư viện bên thứ ba; inject `Clock` cho thời gian.
- [ ] "Coverage 90% thì test tốt chưa?": trả lời bằng mutation testing.
- [ ] Duyệt test AI viết: mỗi test chỉ ra dòng làm nó đỏ, có giá trị biên, không stub `any()` tràn lan.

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
