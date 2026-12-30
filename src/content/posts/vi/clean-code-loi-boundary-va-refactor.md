---
title: "Clean code: xử lý lỗi, boundary và refactor không đổi hành vi"
description: "PR ghi chỉ dọn code, unit test vẫn xanh, vậy mà 338 trong 20.000 đơn lệch một đồng. Cách chụp lại hành vi của code cũ trước khi sửa, những chỗ test hay bỏ sót, và vì sao mã lỗi của SDK nên dừng lại ở adapter."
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
Refactor là đổi cách viết mà kết quả giữ nguyên, kể cả kết quả của những ca lỗi. Với code cũ chưa có test, hãy chạy nó trên thật nhiều input, lưu output lại rồi bắt code mới ra y hệt. Chỗ nào cần đổi hành vi thì để ở commit riêng và nói rõ trong PR.
:::

::::sheet
### Bắt exception và viết message lỗi
Chỉ bắt exception ở nơi xử lý được, còn lại để một chỗ chung xử lý. Sau `catch`, dữ liệu phải còn nhất quán.

```java
throw new PaymentException(
  "Failed to capture payment " + paymentId
  + " for order " + orderId
  + ": gateway returned 402", cause);
```

### Checked exception và unchecked exception
**Checked exception** buộc người gọi phải `catch` hoặc khai `throws`, nên lan ra nhiều method. Service Spring thường dùng unchecked exception cho lỗi nghiệp vụ.

| Loại | Khi nào dùng |
| --- | --- |
| Checked | Lỗi mà người gọi thường tự xử lý được ngay |
| Unchecked | Mặc định cho lỗi nghiệp vụ |
| Bọc lại | Checked của thư viện, bọc trong adapter và giữ `cause` |

### Chọn mock, fake hay object thật
Test nên kiểm hành vi, không chép lại cách cài đặt. Nếu mock mọi thứ rồi `verify` từng lời gọi, test sẽ đỏ mỗi khi refactor.

- Object thật cho value object và logic thuần
- **Fake** (HashMap, `Clock.fixed`) cho phụ thuộc có trạng thái
- **Mock** khi chính lời gọi là hành vi cần kiểm
- Testcontainers cho SQL và Kafka, không mock JDBC

### Bọc SDK bên thứ ba trong adapter
Kiểu dữ liệu của SDK chỉ nằm trong adapter, code còn lại gọi interface của mình. Khi đổi nhà cung cấp, bạn chỉ viết adapter mới.

```mermaid
flowchart TD
  S["Service"] --> P["Port: SmsSender"]
  P --> A["Adapter: AcmeSmsSender"]
  A --> V["SDK Acme"]
  R["ArchUnit trong CI"] -.->|"chặn import vendor"| S
```

### Refactor an toàn bằng golden master
Refactor là đổi cấu trúc code mà giữ nguyên hành vi. **Golden master** là output của code cũ trên nhiều input, code mới phải cho ra y hệt.

```mermaid
flowchart TD
  A["Sinh 20.000 input, seed cố định"] --> B["Chạy code cũ, ghi output"]
  B --> C["Refactor một bước nhỏ"]
  C --> D{"Output y hệt?"}
  D -->|có| E["Commit refactor riêng"]
  D -->|không| F["Revert bước đó"]
```

### Ghi nhớ
- Message lỗi nêu việc gì hỏng, với ai, vì sao, và giữ `cause`.
- Class cần tới năm mock thường làm quá nhiều việc.
- Tách commit refactor khỏi commit đổi hành vi.
- Cách làm tròn tiền là quy tắc nghiệp vụ.
### Điểm phỏng vấn
- Dùng checked hay unchecked trong Spring? → Lỗi nghiệp vụ dùng unchecked, checked của thư viện thì bọc trong adapter.
- Khi nào dùng mock? → Khi chính lời gọi là hành vi cần kiểm.
- Refactor code cũ chưa có test thế nào? → Tạo golden master, sửa từng bước nhỏ và test mỗi bước.
### Lỗi thường gặp
- Làm tròn tiền ở bước trung gian, khiến 338/20.000 đơn lệch 1 đồng.
- Quên test giá trị biên khi đổi `double` sang `BigDecimal`, vì tin golden master phủ hết.
- Log rồi ném lại ở mọi tầng, khiến một lỗi bị log năm lần.
::::

AI tách hàm checkout dài 95 dòng thành mấy hàm nhỏ, PR ghi "chỉ refactor", unit test cũ xanh hết. Trước khi merge, có người cho bản cũ và bản mới cùng chạy trên 20.000 đơn sinh sẵn, và 338 đơn lệch một đồng. Bản mới làm tròn tiền giảm ngay khi tính ra, bản cũ để tới cuối mới làm tròn. Unit test cũ chỉ kiểm những gì người viết từng nghĩ tới, và chưa ai nghĩ tới chuyện làm tròn.

## Ghi lại hành vi của code cũ bằng golden master

**Trước khi refactor, chạy code cũ trên thật nhiều input và lưu output làm chuẩn. Bản mới phải khớp từng dòng. Bộ output đó gọi là golden master.**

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

- Seed `7` cố định, nên đơn nào đỏ hôm nay thì mai chạy lại vẫn đỏ.
- 20.000 ca phải có cả input xấu.
- Output chuẩn phải lấy từ code cũ. AI tự tính kết quả mong đợi thì bạn chỉ đang kiểm suy luận của nó.
- Đơn đã lưu, event đã gửi cũng là hành vi, phải so luôn.
- Giờ chạy và id ngẫu nhiên thì cố định trước, như `ids` ở trên, nếu không lần nào so cũng đỏ.

Có golden master rồi mới sửa code, mỗi lần một bước nhỏ:

```mermaid
flowchart LR
  K["Khoá hành vi:<br/>golden master"] --> B["Refactor<br/>một bước nhỏ"]
  B --> S{"Output<br/>y hệt?"}
  S -->|có| C["Commit<br/>refactor riêng"]
  S -->|không| R["Revert<br/>bước đó"]
```

Output lệch thì revert bước vừa làm, khỏi tìm lỗi trong nhiều thay đổi cùng lúc.

## Test thêm giá trị biên và sửa bug ở commit riêng

**Golden master chỉ bắt được lỗi trên input nó có, nên đổi kiểu dữ liệu thì viết thêm test cho giá trị biên.**

Ví dụ đổi `double` sang `BigDecimal`, 20.000 ca vẫn xanh vì không đơn nào có giá `NaN`:

| Lời gọi | Kết quả |
| --- | --- |
| `Double.parseDouble("NaN")` | Trả về `NaN` |
| `new BigDecimal("NaN")` | Ném lỗi |

Đổi thư viện đọc số cũng cần test thêm. Chỉ đổi tên hay tách hàm bằng IDE thì không cần.

Gặp `catch (Exception e)` lặng lẽ bỏ qua dòng hàng hỏng thì khoan sửa trong PR refactor:

1. Giữ nguyên và ghi lại.
2. Ở commit sau, ném exception nghiệp vụ kế thừa `RuntimeException`, kèm `cause`, để Spring rollback cả đơn.
3. Commit đó gây lỗi thì revert riêng nó, phần refactor vẫn còn.

## Bọc SDK bên thứ ba trong một adapter

**Kiểu dữ liệu, mã lỗi và exception của SDK chỉ nằm trong một adapter, vì nâng phiên bản có thể đổi nghĩa của chúng.**

- Phần còn lại của code gọi interface của mình, ví dụ `SmsSender`.
- Thêm luật ArchUnit hoặc một lệnh `grep` trong CI, chặn import package của hãng ở nơi khác.
- Thư viện chuẩn như `java.time` thì không cần bọc.

Đặt cạnh adapter vài learning test: test gọi thẳng SDK, ghi lại mã nào là lỗi tạm thời, mã nào thử lại cũng vô ích. Chạy lại mỗi lần nâng phiên bản là biết hãng đã đổi gì. Bài tập 2 là sự cố khi thiếu chúng.

## Bài tập

### Bài 1: Duyệt golden master do AI viết

AI mô tả PR: "Golden master 20.000 case, xanh, refactor an toàn". Test này bỏ sót loại lỗi nào? Chứng minh, rồi sửa.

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
Nó chỉ so 8.495 ca thành công, còn 11.505 ca lỗi (hơn 57%) thì bỏ qua. Vì vậy nó chỉ phát hiện lỗi theo một chiều: code mới từ chối nhầm đơn hợp lệ thì đỏ, còn nhận nhầm đơn đáng lẽ bị từ chối thì vẫn xanh.

Muốn chứng minh, cố tình cài một lỗi: cho parser mới coi phương thức thanh toán lạ là `COD`. Code cũ trả `ERROR:...`, dòng `if` bỏ qua ca đó, test vẫn xanh trong khi 2.179 đơn sai giờ đặt được.

Sửa: so mọi phần tử, so cả dữ liệu đã lưu, in số ca theo từng loại kết quả. Câu "case lỗi không ảnh hưởng doanh thu" cũng sai, vì nhận một đơn vượt hạn mức COD hay có giá `NaN` chính là mất tiền.
::::

### Bài 2: Tìm nguyên nhân OTP gửi lỗi sau khi nâng SDK SMS

Nâng SDK SMS xong, tỉ lệ OTP gửi được tụt từ 99,2% xuống 71%, không có alert 5xx nào. Log lặp lại `SmsResult.Rejected: rate limited (code 4290)`. Adapter đang coi `vendorCode / 1000 == 4` là `Rejected`, tức lỗi phía mình, không thử lại. Chuyện gì đang xảy ra, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Bản mới dùng `4290` cho rate limit, một lỗi tạm thời. Adapter xếp mọi mã `4xxx` vào loại thử lại vô ích nên trả `Rejected`. Đó là một kết quả bình thường, không ném exception, nên không có alert nào được gửi.

Trong 15 phút đầu, quay về bản SDK cũ. Hoặc sửa nóng: gặp `4290` thì ném `SmsUnavailableException` để tầng trên thử lại, mỗi lần chờ lâu hơn. Đặt thêm alert theo tỉ lệ `Rejected`.

Sửa gốc là bỏ phép chia `/ 1000`, thay bằng một bảng mã lỗi viết rõ từng mã, mã lạ thì coi là lỗi tạm thời và ghi log cảnh báo. Viết learning test cho ý nghĩa của các mã, chạy lại mỗi lần nâng SDK.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| characterization test | /ˌkærəktəraɪˈzeɪʃn test/ | test ghi lại hành vi hiện tại | "Before touching legacy code I write characterization tests." |
| golden master | /ˈɡəʊldən ˈmɑːstə/ | bộ output chuẩn để so sánh | "The golden master caught a one-dong rounding difference." |
| swallow an exception | /ˈswɒləʊ ən ɪkˈsepʃn/ | bắt exception rồi bỏ qua, không xử lý | "The old code swallowed every exception while parsing items." |
| anti-corruption layer | /ˌænti kəˈrʌpʃn ˈleɪə/ | lớp chống làm hỏng model | "We put an anti-corruption layer in front of the ERP." |
| learning test | /ˈlɜːnɪŋ test/ | test kiểm tra hiểu biết về thư viện | "Our learning tests failed after the SDK upgrade, which saved us." |
| behaviour-preserving | /bɪˈheɪvjə prɪˈzɜːvɪŋ/ | giữ nguyên hành vi | "This commit is behaviour-preserving; the golden master proves it." |
| test double | /test ˈdʌbl/ | đối tượng thay thế trong test | "I prefer a fake over a mock as a test double for repositories." |
| rounding mode | /ˈraʊndɪŋ məʊd/ | cách làm tròn | "The rounding mode is a business rule, not an implementation detail." |
