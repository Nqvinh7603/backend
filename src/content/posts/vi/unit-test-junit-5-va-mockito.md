---
title: "Unit test khi AI viết test giúp bạn: test quyết định, không test dây nối (JUnit và Mockito)"
description: "AI sinh được hàng chục test xanh trong vài giây; câu hỏi là test có đỏ khi logic sai không. Test cái gì ở mức unit, AAA, JUnit 5/6, Mockito (stub, mock, spy, fake, strict stubs, ArgumentCaptor), inject Clock, cách duyệt test AI viết và đo bằng mutation testing thay vì coverage."
date: 2026-11-18
area: spring
level: mid
access: pro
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
  G -->|"Không"| X["Test vô dụng: viết lại"]
  G -->|"Có"| OK["Giữ"]
```

- Test có giá trị khi nó **đỏ lúc hành vi sai**; test xanh với mọi cài đặt là test vô dụng.
- Unit test cho **quyết định** (nhánh, tính toán, normalize, thứ tự); **dây nối** để slice/integration test.
- **Stub** để cấp dữ liệu, **verify** để kiểm tác dụng phụ; không mock value object hay thư viện bên thứ ba.
- **Coverage** đo dòng được chạy qua, không đo được kiểm; **mutation testing** (PIT) mới đo sức bộ test.
- AI viết test nhanh nhưng hay viết **test gương**, thiếu giá trị biên; hỏi "xoá dòng này thì test nào đỏ".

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
| Nhánh, tính toán, normalize | Unit test |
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

## 1. Vấn đề

AI sinh 40 test cho `DiscountService`, coverage 92%, CI xanh. Một PR đổi `>=` thành `>` ở ngưỡng 500.000 đ; không test nào đỏ. Khách mua đúng 500.000 đ **mất giảm giá suốt hai tuần**. Test chỉ thử 100.000 và 1.000.000.

## 2. Ý chính

Một test chỉ bắt được bug nếu có ít nhất một cài đặt sai làm nó đỏ. Test lặp lại cài đặt, hoặc không chạm giá trị biên, xanh với cả code đúng lẫn code sai.

| Kiểu test yếu | Vì sao vẫn xanh | Dấu hiệu khi đọc |
| --- | --- | --- |
| Test gương (mirror) | stub `findById`, gọi, assert đúng thứ đã stub | không nhánh hay phép tính nào được kiểm |
| Thiếu giá trị biên | chỉ thử giá trị xa ngưỡng | không có 499.999, 500.000 |
| Stub quá rộng | `any()` khớp cả id sai | `anyString()`, `any()` khắp nơi |
| Verify thay assert | kiểm "đã gọi", không kiểm kết quả | `verify(...)` mà không `assertThat` |
| Mock value object | test kiểm mock, không kiểm logic | `mock(Money.class)` |

### 2.1 Chọn kỹ thuật nào?

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Unit test (không Spring) | nhánh nghiệp vụ, tính giá, normalize, thứ tự bắt buộc | method chỉ gọi repository rồi trả |
| Slice / integration test | mapping JSON, query, transaction, UNIQUE | logic thuần đã unit test |
| Mock (Mockito) | dependency bạn sở hữu: repository, `Notifier` | value object, DTO, record, class đang test |
| `verify` / `never()` | tác dụng phụ là kết quả: lưu, gửi mail | query: assert kết quả thay vì verify |
| Mutation testing (PIT) | package có logic quan trọng, chạy theo đêm | mỗi commit trên cả repo |

Kim tự tháp test là nguyên tắc chi phí, không phải tỉ lệ bắt buộc: service CRUD thì integration test chiếm phần lớn. Thời gian luôn qua `Clock` inject, không `Instant.now()` trong code được test.

## 3. Trong Java

AAA (Arrange, Act, Assert), một hành vi mỗi test, stub giá trị cụ thể, assert cả điều **không** được xảy ra.

```java
@ExtendWith(MockitoExtension.class)                   // strict stubs: stub thừa làm test đỏ
class UserServiceTest {
    @Mock UserRepository users;
    @Mock PasswordEncoder encoder;
    @InjectMocks UserService service;

    @Test
    void rejectsDuplicateEmailWithoutHashingOrSaving() {
        when(users.existsByEmailIgnoreCase("an@example.dev")).thenReturn(true);

        assertThatThrownBy(() -> service.create(new CreateUserRequest("  AN@Example.dev ", "pw")))
            .isInstanceOf(DuplicateResourceException.class);

        verify(encoder, never()).encode(any());          // đỏ nếu hash trước khi kiểm trùng
        verify(users, never()).save(any());
    }
}
// đỏ nếu bỏ trim/toLowerCase (stub không khớp), đỏ nếu đổi thứ tự kiểm trùng và hash
```

Spring Boot 4 kéo JUnit 6 và Mockito 5; API Jupiter giữ nguyên. `@MockBean` đã bị bỏ, dùng `@MockitoBean`. Ngôn ngữ khác: Go viết table-driven test và fake bằng interface; Jest có `jest.fn()`.

::::deep[Stub, mock, spy, fake]
| Loại | Mục đích | Mockito |
| --- | --- | --- |
| Stub | cấp input gián tiếp | `when(repo.exists(..)).thenReturn(true)` |
| Mock | kiểm output gián tiếp | `verify(repo).save(..)`, `never()` |
| Spy | object thật, override vài method | `spy(real)`, `doReturn(..).when(spy).m()` |
| Fake | cài đặt đơn giản tự viết, có trạng thái | `InMemoryUserRepository` |

`ArgumentCaptor` để kiểm object được lưu (mật khẩu đã hash, email đã normalize). Không `lenient()` để tắt strict stubs: stub thừa là dấu hiệu test không còn khớp code.
::::

## 4. Làm việc với AI

**Giao cho AI:** liệt kê nhánh và giá trị biên của một method, khung test AAA, đọc báo cáo PIT và đề xuất test cho mutant còn sống.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi test chỉ ra được một dòng mà xoá hay đảo thì test đỏ.
- [ ] Có giá trị biên (ngưỡng, ngưỡng trừ một, 0, rỗng, null).
- [ ] Stub dùng giá trị cụ thể; `any()` chỉ ở chỗ thật sự không quan trọng.
- [ ] Không `mock(...)` record, DTO, entity hay class đang test.
- [ ] Không `Instant.now()` hay `Thread.sleep` trong test.

## 5. Bài tập

### Bài 1: "Đã cover 100%"

AI viết test cho `boolean isEligible(long amount) { return amount >= 500_000; }` và báo "line và branch coverage 100%":

```java
@Test void smallOrderIsNotEligible() { assertThat(service.isEligible(100_000)).isFalse(); }
@Test void largeOrderIsEligible()    { assertThat(service.isEligible(1_000_000)).isTrue(); }
```

Mutant nào sống? Thêm đúng test cần thêm.

::::deep[Lời giải Bài 1]
Mutant "đổi `>=` thành `>`" (conditional boundary của PIT) sống: `100_000` và `1_000_000` cho cùng kết quả với cả hai bản. Coverage 100% vì cả hai nhánh đều chạy, nhưng ngưỡng chưa bao giờ bị chạm.

```java
@ParameterizedTest
@CsvSource({"499999, false", "500000, true"})
void eligibilityStartsExactlyAtThreshold(long amount, boolean expected) {
    assertThat(service.isEligible(amount)).isEqualTo(expected);
}
```

`500000, true` giết mutant `>`; `499999, false` giết mutant đổi ngưỡng.
::::

### Bài 2: Test flaky

`tokenExpiresAfterSevenDays` đỏ khoảng 1 trên 50 lần chạy ở CI, chạy lại thì xanh: `expected: false but was: true`. Service gọi `Instant.now()`; test tạo token bằng `Instant.now().plus(Duration.ofDays(7))`. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
Test và service đọc đồng hồ ở hai thời điểm; khi CI chậm hay GC dừng giữa chừng, phép so sánh ở biên ra ngược. Không thêm retry để "xanh".

Sửa: inject `Clock` vào service (`Clock.systemUTC()` ở production); test dùng `Clock.fixed(...)` và `Clock.offset(fixed, Duration.ofDays(8))` để đi qua biên xác định; thêm test đúng tại `expiresAt`.
::::

## Tóm tắt

- Test có giá trị khi nó đỏ lúc hành vi sai.
- Unit test cho quyết định, slice/integration cho dây nối.
- Stub giá trị cụ thể; không mock value object.
- Coverage không đo sức bộ test; mutation testing thì đo.
- Thời gian qua `Clock` inject.

Đọc thêm: [Slice test và Testcontainers](/posts/test-spring-boot-slice-va-testcontainers).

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
