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

Hàm checkout dài 95 dòng, ai cũng ngại sửa. AI tách nó thành mấy hàm nhỏ, đọc dễ hơn hẳn, PR ghi "chỉ refactor", unit test cũ xanh hết. Trước khi merge, có người cho bản cũ và bản mới cùng chạy trên 20.000 đơn sinh sẵn rồi so từng kết quả. Có 338 đơn lệch một đồng. Bản mới làm tròn tiền giảm ngay khi tính ra, bản cũ để tới cuối mới làm tròn.

Unit test cũ không sai. Nó kiểm những gì người viết từng nghĩ tới, và chưa ai nghĩ tới chuyện làm tròn.

## Ghi lại hành vi của code cũ bằng golden master

Gặp một hàm như vậy, phản xạ thường là ngồi đọc cho hiểu hết rồi mới viết test. Làm ngược lại nhanh hơn: cho nó chạy trên thật nhiều input, lưu output làm chuẩn, bản mới phải khớp từng dòng. Bộ output đó gọi là golden master.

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

Số `7` là seed cố định, nên hôm nay đỏ ở đơn nào thì mai chạy lại vẫn đỏ ở đơn đó. Trong 20.000 ca phải có cả input xấu. Output chuẩn thì phải lấy từ code cũ. Nhờ AI viết test này rất nhanh, nhưng nếu nó tự tính kết quả mong đợi thì bạn chỉ đang kiểm suy luận của nó. Còn dòng comment cuối cùng hay bị bỏ qua: đơn đã lưu, event đã gửi cũng là hành vi, phải so luôn.

Có golden master rồi mới sửa code, mỗi lần một bước nhỏ.

```mermaid
flowchart LR
  K["Khoá hành vi:<br/>golden master"] --> B["Refactor<br/>một bước nhỏ"]
  B --> S{"Output<br/>y hệt?"}
  S -->|có| C["Commit<br/>refactor riêng"]
  S -->|không| R["Revert<br/>bước đó"]
```

Output lệch thì revert bước vừa làm, không phải tìm lỗi trong nhiều thay đổi cùng lúc. Hàm có in giờ chạy hay id ngẫu nhiên thì cố định chúng trước, như `ids` ở đoạn code trên, nếu không lần nào so cũng đỏ.

## Test thêm giá trị biên và sửa bug ở commit riêng

Golden master chỉ phát hiện được lỗi trên những input nó có. Bạn đổi `double` sang `BigDecimal`, 20.000 ca vẫn xanh vì không đơn nào có giá `NaN`. Lên production mới biết `Double.parseDouble("NaN")` trả về `NaN` bình thường còn `new BigDecimal("NaN")` ném lỗi. Mỗi lần đổi kiểu dữ liệu hoặc đổi thư viện đọc số, mình viết thêm vài ca riêng cho các giá trị biên. Chỉ đổi tên hay tách hàm bằng IDE thì không cần.

Rồi sẽ gặp một `catch (Exception e)` lặng lẽ bỏ qua dòng hàng hỏng và tính tiếp. Nó trông như bug, và nhiều khả năng đúng là bug. Nhưng sửa luôn trong PR này thì PR không còn là refactor nữa. Giữ nguyên, ghi lại, rồi sửa ở commit sau: ném một exception nghiệp vụ kế thừa `RuntimeException`, kèm `cause`, để Spring rollback cả đơn. Nếu commit đó gây lỗi, bạn revert riêng nó mà vẫn giữ được phần refactor.

## Bọc SDK bên thứ ba trong một adapter

SDK bên thứ ba cũng có thể đổi hành vi, và bạn không được review thay đổi đó. Nâng SDK gửi SMS lên một phiên bản, một mã lỗi có thể mang nghĩa khác.

Vì vậy kiểu dữ liệu, mã lỗi và exception của SDK chỉ nên nằm trong một adapter. Phần còn lại của code gọi interface của mình, ví dụ `SmsSender`. Muốn chắc thì thêm một luật ArchUnit, hay chỉ một lệnh `grep` trong CI, chặn việc import package của hãng ở nơi khác. Thư viện chuẩn như `java.time` thì không cần bọc.

Đặt cạnh adapter vài test gọi thẳng SDK, ghi lại điều bạn đang dựa vào: mã nào là lỗi tạm thời, mã nào thử lại cũng vô ích. Người ta gọi đó là learning test. Chúng chẳng kiểm code của bạn, nhưng mỗi lần nâng phiên bản chạy lại là biết hãng đã đổi gì. Bài tập 2 là một sự cố xảy ra khi thiếu learning test.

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
