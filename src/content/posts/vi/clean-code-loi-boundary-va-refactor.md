---
title: "Clean code: xử lý lỗi, boundary và refactor không đổi hành vi"
description: "Vì sao refactor \"chỉ dọn code\" vẫn làm lệch tiền: hành vi ẩn nằm ở nhánh lỗi, boundary với SDK, chỗ đổi kiểu và làm tròn. Khoá hành vi bằng golden master trước, bọc SDK sau adapter, và cách duyệt characterization test lẫn refactor do AI viết."
date: 2026-11-18
area: oop-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [clean-code, refactoring, characterization-test, checked-exception, anti-corruption-layer]
---

> Cụm bài **Clean code**: [1. Code dễ đọc cho người và AI](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) · **2. Xử lý lỗi, boundary và refactor**

:::summary
```mermaid
flowchart LR
  K["Khoá hành vi:<br/>golden master"] --> B["Refactor<br/>một bước nhỏ"]
  B --> S{"Output<br/>y hệt?"}
  S -->|có| C["Commit<br/>refactor riêng"]
  S -->|không| R["Revert<br/>bước đó"]
```

- Refactor đổi cấu trúc, giữ hành vi quan sát được; hành vi ẩn hay nằm ở nhánh lỗi, boundary và chỗ đổi kiểu.
- Khoá hành vi trước bằng **golden master**: 20.000 input seed cố định, code mới phải ra y hệt code cũ.
- Golden master chỉ bảo vệ input bộ sinh tạo ra; chỗ đổi kiểu hay đổi thư viện cần probe riêng.
- Kiểu của SDK bên thứ ba chỉ sống trong adapter; lỗi domain unchecked; `catch` để lại trạng thái nhất quán.
- AI viết characterization test và bước refactor cơ học nhanh; bạn duyệt bộ input và mọi khác biệt.

**Đọc tiếp nếu:** bạn sắp nhờ AI refactor code cũ chưa có test, hoặc phải duyệt một PR "chỉ refactor".
:::

::::sheet
### Xử lý lỗi cho đúng
Coi khối `try` như một transaction: **`catch` phải để lại trạng thái nhất quán**. Chỉ bắt lỗi ở nơi làm được gì đó (retry, fallback), còn lại xử lý tập trung.

```java
throw new PaymentException(
  "Failed to capture payment " + paymentId
  + " for order " + orderId
  + ": gateway returned 402", cause);
```

### Checked hay unchecked
**Checked exception** bắt người gọi `catch` hoặc khai `throws`, nên lan khắp chữ ký. Service Spring dùng **unchecked** cho lỗi domain.

| Loại | Khi nào dùng |
| --- | --- |
| Checked | Lỗi mà người gọi thường phục hồi được tại chỗ |
| Unchecked | Mặc định cho exception domain |
| Bọc lại | Checked của thư viện, tại boundary, giữ `cause` |

### Mock, fake hay object thật
Test kiểm **hành vi**, không chép lại cách cài đặt. Mock mọi thứ rồi `verify` từng lời gọi làm test đỏ khi refactor.

- **Object thật**: value object, logic thuần
- **Fake** (HashMap, `Clock.fixed`): phụ thuộc có trạng thái
- **Mock**: khi tương tác chính là hành vi
- SQL, Kafka thật: Testcontainers thay vì mock JDBC

### Bọc SDK sau adapter
Kiểu của bên thứ ba chỉ sống trong **adapter**; lõi nói chuyện qua interface của mình. Đổi nhà cung cấp là viết adapter mới.

```mermaid
flowchart TD
  S["Service"] --> P["Port: SmsSender"]
  P --> A["Adapter: AcmeSmsSender"]
  A --> V["SDK Acme"]
  R["ArchUnit trong CI"] -.->|"chặn import vendor"| S
```

### Refactor an toàn bằng golden master
Refactor là đổi cấu trúc, **giữ hành vi**. Ghi output code cũ trên nhiều input, mọi bản sau phải ra y hệt.

```mermaid
flowchart TD
  A["Sinh 20.000 input, seed cố định"] --> B["Chạy code cũ, ghi output"]
  B --> C["Refactor một bước nhỏ"]
  C --> D{"Output y hệt?"}
  D -->|có| E["Commit refactor riêng"]
  D -->|không| F["Revert bước đó"]
```

### Ghi nhớ
- Message lỗi: cái gì hỏng, với ai, vì sao, giữ `cause`.
- Cần năm mock thường là class làm quá nhiều.
- Tách commit refactor khỏi commit đổi hành vi.
- Cách làm tròn tiền là quy tắc nghiệp vụ.
### Điểm phỏng vấn
- Checked hay unchecked trong Spring? → Domain unchecked, bọc checked của thư viện ở boundary.
- Khi nào dùng mock? → Khi tương tác là hành vi cần kiểm.
- Refactor code cũ không test? → Golden master trước, bước nhỏ, chạy test mỗi bước.
### Lỗi thường gặp
- Làm tròn tiền ở bước trung gian: lệch 1 đồng ở 338/20.000 đơn.
- Tin golden master phủ mọi input: đổi `double` sang `BigDecimal` cần probe riêng.
- Log rồi ném lại ở mọi tầng: một lỗi bị log năm lần.
::::

## 1. Vấn đề

AI refactor hàm checkout 95 dòng, PR ghi "chỉ refactor", unit test cũ vẫn xanh. Golden master 20.000 đơn thì đỏ: 338 đơn lệch một đồng vì tiền giảm bị làm tròn sớm. Không test cũ nào kiểm cách làm tròn.

## 2. Ý chính

Unit test kiểm những gì tác giả nghĩ tới. Hành vi ẩn nằm ở chỗ không ai nghĩ tới. Quy tắc: **khoá hành vi trước, đổi cấu trúc sau**, mỗi commit chỉ đổi một trong hai. Ở boundary, dịch thứ lạ sang kiểu của mình đúng một lần.

| Chỗ giấu hành vi | Ví dụ | Vì sao test cũ không bắt |
| --- | --- | --- |
| Nhánh lỗi | `catch (Exception e)` lặng lẽ bỏ dòng hàng hỏng | test chỉ đưa input hợp lệ |
| Boundary | SDK trả mã `4xxx` cho lỗi phía mình | mock trả đúng thứ mình bảo nó trả |
| Đổi kiểu | `Double.parseDouble` nhận `NaN`, `new BigDecimal(String)` thì không | không ai sinh input `NaN` |
| Làm tròn | làm tròn từng bước hay một lần ở cuối | lệch một đồng trông như đúng |

### 2.1 Dùng kỹ thuật nào?

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Golden master | code cũ chưa test, output so được | output chứa thời gian, id ngẫu nhiên chưa cố định được |
| Probe giá trị biên | refactor đổi kiểu hoặc đổi thư viện parse | chỉ đổi tên, tách hàm bằng IDE |
| Adapter bọc SDK | SDK, API team khác đổi phiên bản, ném lỗi lạ | thư viện chuẩn ổn định như `java.time` |


## 3. Trong Java

```java
@Test
void refactorKeepsBehaviour() {
    List<Map<String, Object>> cases = cases(7, 20_000);   // seed cố định, có cả input xấu
    List<String> before = cases.stream().map(new legacy.OrderProcessor()::process).toList();
    List<String> savedRows = new ArrayList<>();
    AtomicInteger ids = new AtomicInteger(1000);
    CheckoutService svc = new CheckoutService(
            (id, cid, total, pm) -> savedRows.add(id + "," + cid + "," + total + "," + pm),
            () -> "O" + ids.incrementAndGet());
    List<String> after = cases.stream().map(svc::process).toList();
    assertEquals(before, after);   // từng phần tử, kể cả "ERROR:<code>"
    // và so savedRows với legacy.OrderProcessor.DB: side effect cũng là hành vi
}
```

Ngôn ngữ khác: Go hay để file golden trong `testdata/`; Node.js có snapshot test của Jest; C# có Verify.

::::deep[Xử lý lỗi và boundary]
- **Lỗi domain unchecked** (`InsufficientStockException extends RuntimeException`): Spring rollback mặc định với unchecked, và code gọi không phải khai báo `throws` khắp nơi. Checked exception để cho API thư viện mà người gọi phục hồi được tại chỗ.
- Không `catch (Exception e)` rồi nuốt. Bọc lại thì giữ `cause`; message không chứa số thẻ, token.
- `catch` phải để lại trạng thái nhất quán: rollback, hoặc không sửa gì trước khi chắc thành công.
- **Adapter**: kiểu và exception của SDK chỉ sống trong một package; cả repo không import package vendor ngoài đó (kiểm bằng `grep` hoặc ArchUnit).
- **Learning test**: vài test gọi thẳng SDK để ghi lại hành vi bạn dựa vào (mã lỗi nào nghĩa là gì). Chạy lại mỗi lần nâng phiên bản.
::::

## 4. Làm việc với AI

**Giao cho AI:** liệt kê nhánh và giá trị biên, viết bộ sinh input có seed và characterization test, đề xuất từng bước refactor nhỏ, viết adapter và learning test.

**Tự kiểm trong code AI viết:**

- [ ] Kỳ vọng trong test lấy từ output của code **cũ**, không do AI tự suy hay tính lại bằng code mới.
- [ ] Bộ input có seed cố định và có cả case lỗi; in số case theo từng loại kết quả.
- [ ] Test so cả side effect (dòng đã lưu, event đã gửi), không chỉ giá trị trả về.
- [ ] Không còn `catch (Exception e)` nuốt lỗi; không import package vendor ngoài adapter.
- [ ] Mô tả PR liệt kê mọi khác biệt hành vi; thay đổi hành vi nằm ở commit riêng.

## 5. Bài tập

### Bài 1: Duyệt golden master do AI viết

AI mô tả PR: "Golden master 20.000 case, xanh, refactor an toàn". Tìm chỗ test không bảo vệ, nêu cách chứng minh, sửa.

```java
@Test
void goldenMaster() {
    for (Map<String, Object> c : cases(7, 20_000)) {
        String before = new legacy.OrderProcessor().process(c);
        String after = svc.process(c);
        // chỉ so đơn đặt thành công cho gọn, case lỗi không ảnh hưởng doanh thu
        if (before.startsWith("OK")) assertEquals(before, after);
    }
}
```

::::deep[Lời giải Bài 1]
Test chỉ so 8.495 case thành công; 11.505 case lỗi (57%) không được bảo vệ. Nó chỉ bảo vệ một chiều: code mới từ chối nhầm đơn hợp lệ thì đỏ, nhưng **nhận** nhầm đơn lẽ ra bị từ chối thì vẫn xanh.

Chứng minh bằng mutant: cho parser mới coi phương thức thanh toán lạ là `COD`. Code cũ trả `ERROR:...`, dòng `if` bỏ qua, test xanh, trong khi 2.179 đơn sai giờ được đặt.

Sửa: so mọi phần tử, so thêm dữ liệu đã lưu, in số case theo loại kết quả. "Case lỗi không ảnh hưởng doanh thu" sai: nhận đơn vượt COD hay giá `NaN` chính là mất tiền.
::::

### Bài 2: Đọc sự cố sau khi nâng SDK

Nâng SDK SMS, tỉ lệ OTP gửi được tụt từ 99,2% xuống 71%, không có alert 5xx nào. Log lặp lại `SmsResult.Rejected: rate limited (code 4290)`. Adapter coi `vendorCode / 1000 == 4` là `Rejected` (lỗi phía mình, không retry). Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** bản mới dùng `4290` cho rate limit, một lỗi tạm thời. Adapter xếp mọi `4xxx` vào "retry vô ích", trả `Rejected`. `Rejected` là kết quả bình thường, không phải exception, nên không alert nào bắn.
- **15 phút:** rollback về bản SDK cũ, hoặc hotfix: `4290` ném `SmsUnavailableException` để tầng trên retry có backoff. Thêm alert theo tỉ lệ `Rejected`.
- **Sửa gốc:** thay quy tắc `/ 1000` bằng bảng mã lỗi tường minh, mã lạ mặc định là lỗi tạm thời và có log cảnh báo. Viết learning test cho ngữ nghĩa mã lỗi, chạy lại mỗi lần nâng SDK.
::::

## Tóm tắt

- Refactor giữ hành vi quan sát được, kể cả nhánh lỗi và cách làm tròn.
- Khoá hành vi bằng golden master trước; kỳ vọng lấy từ code cũ.
- So cả side effect; đổi kiểu cần probe riêng.
- Kiểu và mã lỗi của SDK chỉ sống trong adapter, có learning test.
- Thay đổi hành vi nằm ở commit riêng và được ghi trong PR.

Đọc thêm: [Code dễ đọc cho người và AI](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| characterization test | /ˌkærəktəraɪˈzeɪʃn test/ | test ghi lại hành vi hiện tại | "Before touching legacy code I write characterization tests." |
| golden master | /ˈɡəʊldən ˈmɑːstə/ | bộ output chuẩn để so sánh | "The golden master caught a one-dong rounding difference." |
| swallow an exception | /ˈswɒləʊ ən ɪkˈsepʃn/ | nuốt exception, bỏ qua lỗi | "The old code swallowed every exception while parsing items." |
| anti-corruption layer | /ˌænti kəˈrʌpʃn ˈleɪə/ | lớp chống làm hỏng model | "We put an anti-corruption layer in front of the ERP." |
| learning test | /ˈlɜːnɪŋ test/ | test kiểm tra hiểu biết về thư viện | "Our learning tests failed after the SDK upgrade, which saved us." |
| behaviour-preserving | /bɪˈheɪvjə prɪˈzɜːvɪŋ/ | giữ nguyên hành vi | "This commit is behaviour-preserving; the golden master proves it." |
| test double | /test ˈdʌbl/ | đối tượng thay thế trong test | "I prefer a fake over a mock as a test double for repositories." |
| rounding mode | /ˈraʊndɪŋ məʊd/ | cách làm tròn | "The rounding mode is a business rule, not an implementation detail." |
