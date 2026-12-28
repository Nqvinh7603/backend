---
title: "Unit test khi AI viết test giúp bạn: test quyết định, không test dây nối (JUnit và Mockito)"
description: "40 test xanh, coverage 92%, vậy mà một dấu >= đổi thành > lọt qua và khách mất giảm giá suốt hai tuần. Cách đọc một bộ test do AI viết để biết nó có bắt được lỗi không, và cách viết test đáng giữ."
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
Một test đáng giữ khi có một cách viết sai nào đó làm nó đỏ. Unit test hợp với chỗ code phải quyết định hay tính toán, còn câu query và phần nối các tầng thì để test có database thật lo. Coverage chỉ cho biết dòng nào đã chạy qua. Muốn biết test có nhận ra thay đổi không thì sửa thử code rồi chạy lại, hoặc để công cụ như PIT làm giúp.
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

AI sinh 40 test cho `DiscountService` trong chưa đầy một phút. Coverage 92%, CI xanh, PR được duyệt nhanh. Ít lâu sau, một PR khác đổi `>=` thành `>` ở ngưỡng 500.000 đ. Cả 40 test vẫn xanh. Khách mua đúng 500.000 đ mất giảm giá suốt hai tuần, tới khi có người gọi lên hỏi.

Mở bộ test ra thì thấy nó thử đơn 100.000 và đơn 1.000.000. Hai số đó cho kết quả như nhau dù dấu so sánh là gì. Chỗ dễ sai nhất là quanh con số 500.000 thì không có test nào chạm tới.

## Thử làm hỏng code

Khi duyệt test, mình chọn một dòng trong code chính, tưởng tượng xoá nó hoặc đảo dấu của nó, rồi tìm xem test nào sẽ đỏ. Không tìm ra thì dòng đó chưa được kiểm, coverage bao nhiêu cũng vậy, vì coverage chỉ ghi nhận là dòng đó có chạy qua.

Làm vài lần sẽ quen mặt mấy kiểu test luôn xanh. Có kiểu dặn mock trả về một user, gọi service, rồi kiểm là nhận được đúng user đó. Nó chỉ soi lại điều chính nó vừa dặn. Có kiểu dùng `any()` hay `anyString()` khắp nơi, nên code truyền nhầm id vẫn khớp. Có kiểu chỉ kiểm là "đã gọi" mà không nhìn tới kết quả.

PIT tự động hoá đúng cách soi này. Nó sửa từng chỗ nhỏ trong code, như đổi `>=` thành `>`, chạy lại test, rồi liệt kê những chỗ sửa mà không test nào phát hiện. Người ta gọi đó là mutation testing. Nó chạy lâu, nên chỉ để cho package có logic tiền nong, chạy ban đêm. Danh sách nó đưa ra lại rất hợp để giao cho AI viết tiếp test còn thiếu.

## Chỗ nào đáng viết unit test

Unit test chạy trong vài mili giây vì không khởi động Spring, không có database. Hợp nhất là những chỗ code phải quyết định: giảm bao nhiêu, email này chuẩn hoá ra sao, kiểm trùng trước hay mã hoá mật khẩu trước.

Method chỉ gọi repository rồi trả về thì chẳng có quyết định nào để kiểm. Thứ có thể sai ở đó là câu query, tên cột, JSON trả ra, và mock không nói được gì về những thứ này. Để chúng cho [slice test và Testcontainers](https://steelreed.com/posts/test-spring-boot-slice-va-testcontainers/). Một service chủ yếu là CRUD mà có nhiều integration test hơn unit test cũng là bình thường.

## Một test nói rõ điều không được xảy ra

Ví dụ dưới đây là đăng ký tài khoản với email đã tồn tại. Nó chia ba phần, chuẩn bị, gọi, kiểm tra, hay gọi là Arrange, Act, Assert.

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

Mình đã thử làm hỏng service hai kiểu. Bỏ phần cắt khoảng trắng và viết thường thì mock không nhận ra email nữa, không có exception, test đỏ. Chuyển việc mã hoá mật khẩu lên trước thì Mockito báo `NeverWantedButInvoked`. Test bắt được cả hai nhờ hai chi tiết nhỏ: email gửi vào cố tình viết lộn xộn, còn mock thì chỉ nhận đúng một chuỗi cụ thể.

Tên test cũng đáng bỏ công. Lúc CI đỏ, dòng đầu tiên bạn đọc là cái tên này, nên để nó nói luôn điều mong đợi.

Spring Boot 4 dùng JUnit 6 và Mockito 5, đoạn trên chạy nguyên như với JUnit 5. Trong test có nạp Spring thì `@MockBean` đã bị bỏ, dùng `@MockitoBean`.

## Mock ít thôi

Mình chỉ mock những thứ làm test chậm hoặc có tác dụng ra bên ngoài, và do team viết ra interface: repository, bộ gửi thông báo. `Money`, DTO hay entity thì cứ `new` thật. Mock `Money` là đang kiểm con số do chính mình dặn, phép cộng bên trong không hề chạy. SDK của bên khác thì bọc sau một interface của mình rồi mock interface đó.

Thứ nào trả dữ liệu cho code thì chỉ cần dặn nó trả gì (stub), rồi kiểm kết quả cuối cùng. `verify` để dành cho lúc bản thân lời gọi là kết quả, như đã gửi mail hay không được lưu. `verify` mọi thứ thì mỗi lần sửa cách viết bên trong là test đỏ hàng loạt, dù chẳng có gì sai.

Mockito cũng làm test đỏ khi có một dòng `when` không ai dùng tới. Hơi phiền, nhưng nó báo rằng test và code đã đi lệch nhau. Hãy xoá dòng thừa, đừng thêm `lenient()` cho im.

## Bài tập

### Bài 1: "Đã cover 100%"

AI viết test cho `boolean isEligible(long amount) { return amount >= 500_000; }` và báo "line và branch coverage 100%":

```java
@Test void smallOrderIsNotEligible() { assertThat(service.isEligible(100_000)).isFalse(); }
@Test void largeOrderIsEligible()    { assertThat(service.isEligible(1_000_000)).isTrue(); }
```

Sửa code kiểu gì thì hai test này không nhận ra? Thêm đúng phần còn thiếu.

::::deep[Lời giải Bài 1]
Đổi `>=` thành `>` là qua. Đổi ngưỡng thành 400.000 hay 600.000 cũng qua. Coverage vẫn 100% vì cả hai nhánh đều có chạy.

```java
@ParameterizedTest
@CsvSource({"499999, false", "500000, true"})
void eligibilityStartsExactlyAtThreshold(long amount, boolean expected) {
    assertThat(service.isEligible(amount)).isEqualTo(expected);
}
```

Dòng `500000, true` bắt được dấu `>` và ngưỡng bị nâng lên. Dòng `499999, false` bắt được ngưỡng bị hạ xuống.
::::

### Bài 2: Test lúc xanh lúc đỏ

`tokenExpiresAfterSevenDays` đỏ khoảng 1 trên 50 lần chạy ở CI, chạy lại thì xanh: `expected: false but was: true`. Service gọi `Instant.now()`, còn test tạo token bằng `Instant.now().plus(Duration.ofDays(7))`. Vì sao, và sửa thế nào?

::::deep[Lời giải Bài 2]
Test và service xem đồng hồ ở hai thời điểm khác nhau. Bình thường cách nhau rất ít, nhưng lúc CI chậm hay GC chen vào giữa thì phép so sánh ngay sát mốc 7 ngày ra ngược. Cho chạy lại tới khi xanh chỉ giấu nó đi.

Hãy đưa `Clock` vào service qua constructor. Chạy thật dùng `Clock.systemUTC()`, test dùng `Clock.fixed(...)`, muốn nhảy qua hạn thì `Clock.offset(fixed, Duration.ofDays(8))`. Giờ đã đứng yên nên viết thêm được một test đúng tại thời điểm hết hạn, chỗ mà trước đó không ai dám viết.
::::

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
