## Tóm tắt

Tối mở bán 12.12 (02/12, 13:04–13:44 UTC), acquirer xử lý thẻ chậm dần tới p99 khoảng 2,5 s. payment-service gọi acquirer với read timeout 2 s và retry tối đa 3 lần, nhưng mỗi lần thử lại sinh một Idempotency-Key mới. Khi request bị timeout sau lúc acquirer đã trừ tiền, lần retry trở thành một giao dịch hoàn toàn mới. 1.684 đơn (khoảng 1,8% số đơn trong thời gian đó) bị trừ tiền 2 hoặc 3 lần, tổng cộng khoảng 2,1 tỷ đồng phải hoàn. Tỉ lệ lỗi của chúng tôi vẫn chỉ 0,3%, nên tín hiệu duy nhất là số liệu tiền và phiếu hỗ trợ.

## Diễn biến (UTC)

| Giờ | Sự kiện |
| --- | --- |
| 13:00 | Mở bán 12.12, lưu lượng tăng từ 34 lên 41 lượt thanh toán/giây |
| 13:03 | Acquirer bắt đầu chậm (trang trạng thái của họ đăng lúc 13:24) |
| 13:04 | `Read timed out` và `Retrying charge for order … attempt 2/3` đầu tiên; p99 đo phía mình đứng yên ở 2.000 ms |
| 13:09 | Số capture trên mỗi đơn PAID vượt 1,005 |
| 13:11 | Phiếu hỗ trợ gắn nhãn `double_charge` đầu tiên |
| 13:14 | Alert PaymentsCapturedPerPaidOrderHigh (SEV1) bắn ở mức 1,021 |
| 13:15 | notification-service bị rebalance Kafka; loại trừ vì không nằm trên luồng thanh toán |
| 13:16 | On-call nhận INC-2412 |
| 13:19 | Dashboard acquirer: 0 lần replay idempotent trong 60 phút, 412 mã đơn bị trừ tiền dưới 2 key khác nhau trở lên |
| 13:29 | Trace: mỗi đơn bị trừ trùng chỉ có một POST /api/payments, trong đó có timeout rồi retry với key mới |
| 13:44 | Giảm nhẹ: read timeout 2 s → 5 s; hết timeout, hết trừ trùng |
| 13:50 | Alert tự đóng |
| 13:52 | Acquirer hồi phục |
| 14:05 | Deploy bản sửa: key lấy từ đơn hàng (`pay-<orderId>`) |
| 14:10 | Đối soát: 1.684 đơn (1.531 đơn bị trừ 2 lần, 153 đơn 3 lần); rà lại 30 ngày tìm thêm 214 đơn |
| 14:12 | Bắt đầu hoàn tiền hàng loạt, gửi email cho khách |
| 14:15 | Trả read timeout về 2 s |

## Nguyên nhân gốc

`PaymentService.pay` truyền `attempt -> acquirer.charge(chargeRequest(order))` cho `RetryTemplate`, còn `chargeRequest` tạo Idempotency-Key bằng `UUID.randomUUID()`. Retry chạy lại toàn bộ callback, nên lần thử nào cũng mang một key mới.

Timeout chỉ có nghĩa "không có trả lời trong 2 s", không có nghĩa "chưa trừ tiền". Khi acquirer có p99 2,5 s, 4,6% request bị timeout, và khoảng 40% trong số đó đã capture xong. Acquirer có tôn trọng idempotency key, nhưng chỉ khi nhận lại đúng key cũ: gặp key mới, họ xử lý lần retry như một giao dịch mới, và làm vậy là đúng. Vì thế số lần replay idempotent luôn bằng 0. Lỗi này vẫn âm thầm xảy ra cả lúc độ trễ bình thường (214 đơn trong 30 ngày); acquirer chậm chỉ biến nó từ hiếm gặp thành 1,8%.

## Cách sửa

Key định danh ý định thanh toán (đơn hàng), không phải lần gọi HTTP. Dựng request một lần, bên ngoài retry, với key giữ nguyên kể cả khi order-service gọi lại sau 504:

```java
AcquirerClient.ChargeRequest request = new AcquirerClient.ChargeRequest(
        "pay-" + order.id(), order.id(), order.cardToken(), order.amount(), order.currency());
AcquirerClient.Charge charge = retry.execute("charge for order " + order.id(),
        attempt -> acquirer.charge(request));   // cùng key ở mọi lần thử → replay, không capture lần 2
```

Vẫn giữ retry (request bị mất trước khi tới acquirer vẫn phải thành đơn bán được); 4xx vẫn không bao giờ retry. Vì sao không dùng các cách sửa nhanh: tắt retry biến request thất lạc thành mất doanh thu và để lại đơn PENDING đã bị trừ tiền; tăng timeout chỉ giảm tần suất; coi timeout là FAILED thì lấy tiền của khách mà đơn vẫn hỏng; UUID tạo một lần mỗi lời gọi vẫn trừ trùng khi order-service gọi lại sau 504.

## Phòng ngừa

- Luật code và test: Idempotency-Key phải lấy từ hoặc lưu cùng thực thể nghiệp vụ, không bao giờ sinh bên trong callback retry; contract test giả lập "đã trừ tiền rồi mất phản hồi".
- Alert theo tiền chứ không chỉ theo lỗi: số capture trên mỗi đơn PAID, webhook `charge.captured` không khớp đơn, cùng đối soát hằng ngày với báo cáo quyết toán.
- Theo dõi phản hồi `Idempotent-Replayed`: đang có retry mà replay bằng 0 nghĩa là key sai.
- Test chèn lỗi với acquirer giả (trừ tiền rồi bỏ phản hồi) trước mỗi đợt mở bán.
- Kết quả chưa rõ (504) đưa vào luồng đối soát PENDING_PAYMENT, hỏi acquirer theo mã đơn thay vì đánh dấu đơn thất bại.

## Phỏng vấn: "Kể về một sự cố bạn từng xử lý"

**Tình huống**: trong một đợt mở bán, acquirer chậm và khoảng 1,8% đơn bị trừ tiền hai lần, trong khi tỉ lệ lỗi của chúng tôi trông vẫn bình thường. **Nhiệm vụ**: tôi trực on-call; phải chặn việc trừ trùng, tìm hiểu vì sao idempotency không bảo vệ được, và trả tiền lại cho khách. **Hành động**: tôi lần theo một đơn bị trừ trùng qua tracing: một request, một lần read timeout, rồi một lần retry mang Idempotency-Key khác, còn dashboard của acquirer cho thấy không có lần replay idempotent nào. Chúng tôi giảm nhẹ bằng cách nâng read timeout lên trên p99 của acquirer, rồi deploy bản sửa lấy key từ mã đơn để mọi lần retry, của mình hay của bên gọi, đều nhận lại giao dịch gốc. Đối soát tìm ra toàn bộ đơn trùng và chúng tôi chủ động hoàn tiền. **Kết quả**: trừ trùng về 0 vài phút sau khi giảm nhẹ, cả 1.684 khách được hoàn tiền ngay trong tối, và chúng tôi thêm alert theo số liệu tiền cùng test chèn lỗi lẽ ra đã bắt được lỗi này, vì hoá ra nó đã âm thầm xảy ra với tần suất thấp suốt một tháng trước đó.

## Người phỏng vấn thường hỏi tiếp

- *Sao không tắt retry cho xong?* Timeout cũng có thể là request chưa hề tới; không retry thì những đơn đó mất doanh thu, còn đơn đã bị trừ tiền mà timeout thì kẹt ở PENDING trong khi tiền của khách đã bị lấy.
- *Sao không tạo UUID ngẫu nhiên một lần cho mỗi request?* Cách đó sửa được retry của mình, nhưng order-service gọi lại sau 504 bằng một lời gọi mới; key phải gắn với ý định thanh toán và sống qua nhiều lời gọi, nhiều pod.
- *Nếu khách bị từ chối rồi trả lại bằng thẻ khác thì sao?* Đó là một ý định thanh toán mới: lưu số lần thanh toán hoặc một key mới trên đơn, để retry cùng lần thì replay, còn lần mới thì trừ tiền.
- *Làm sao phát hiện sớm hơn?* Tỉ lệ capture trên đơn đã thanh toán, webhook không khớp đơn, và replay bằng 0 trong khi retry lớn hơn 0. Alert theo tỉ lệ lỗi không thấy được vì retry vẫn thành công.
- *Tăng timeout có phải là cách sửa không?* Không. Nó chỉ làm lỗi ít xảy ra hơn; timeout nào xảy ra sau lúc capture vẫn trừ trùng.
