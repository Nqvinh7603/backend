---
title: "Bạn xử lý bất đồng về thiết kế với đồng nghiệp thế nào? Disagree and commit nghĩa là gì?"
level: senior
access: pro
order: 630
subtopic: people
tags: [disagreement, communication, trade-off]
posts: [code-review-bat-dong-va-review-mau, mentoring-cho-senior-engineer, phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [code-review-what-to-look-for, giving-critical-feedback-engineer, deadline-pressure-estimate-communication, trade-off-analysis-like-senior]
quiz:
  question: "Team đã chốt phương án mà bạn phản đối. Disagree and commit nghĩa là bạn làm gì?"
  options:
    - "Làm hết sức theo quyết định; có dữ liệu mới thì mở lại"
    - "Làm theo, nhưng âm thầm giữ phương án của mình làm dự phòng"
    - "Tiếp tục phản đối trong mọi PR có liên quan"
    - "Im lặng đồng ý ngay từ đầu để tránh xung đột"
  answer: 0
  why: "Phản đối rõ trước khi chốt, đã chốt thì làm hết sức, chỉ mở lại khi có dữ liệu mới. Im lặng từ đầu bỏ mất phần disagree; cãi tiếp sau khi chốt bỏ mất phần commit."
---

## Trả lời ngắn

Hỏi **lý do của người kia** trước, rồi tách **khẩu vị** khỏi **nguyên tắc**: khẩu vị thì để tác giả quyết; chạm nguyên tắc (đúng đắn, bảo mật, chi phí vận hành) thì đưa về **tiêu chí và dữ liệu**, bế tắc thì nhờ người có quyền quyết. Đã chốt thì **disagree and commit**.

```mermaid
flowchart TD
  B["Bất đồng thiết kế"] --> W["Hỏi lý do của họ"]
  W --> K{"Chỉ là khẩu vị?"}
  K -->|"Có"| A["Để tác giả quyết"]
  K -->|"Không"| D["Tiêu chí, dữ liệu, nói trực tiếp"]
  D -->|"vẫn bế tắc"| E["Người có quyền quyết"]
  E --> C["Disagree and commit"]
```

**3 ý phải nói:**

1. **Hỏi lý do trước**; tách **khẩu vị** khỏi **nguyên tắc** (đúng đắn, bảo mật, chi phí vận hành).
2. Đưa về **tiêu chí, dữ liệu, trade-off viết ra**; sau **2–3 lượt comment** thì gọi điện; quyết định lớn ghi **ADR**.
3. **Disagree and commit**: phản đối rõ trước khi chốt, làm hết sức sau khi chốt, có dữ liệu mới thì mở lại.

## 1. Tình huống mẫu (STAR)

- **Situation**: đồng nghiệp gọi đồng bộ sang service thanh toán; mình muốn dùng event qua Kafka.
- **Task**: chọn đúng cách mà không làm chậm release, không làm căng thẳng.
- **Action**: hỏi vì sao bạn ấy chọn đồng bộ: cần trả kết quả ngay cho người dùng. Mình viết một trang so sánh độ trễ, xử lý khi thanh toán chậm, độ phức tạp vận hành. Sau 15 phút gọi nhanh, cả hai đồng ý: thanh toán gọi đồng bộ có **timeout và circuit breaker**, thông báo đi qua event.
- **Result**: release đúng hẹn; ba tháng sau thanh toán chậm, circuit breaker giữ checkout không sập.

## 2. Nguyên tắc khi tranh luận

- Sau **2–3 lượt comment** qua lại thì gọi điện hoặc gặp trực tiếp.
- Nói về **hệ quả đo được**, không nói "cách của tôi đẹp hơn".
- Với junior, nếu chỉ là khẩu vị thì để họ làm theo cách của họ: họ học nhiều hơn và có trách nhiệm hơn.
- Quyết định quan trọng ghi thành **ADR** (Architecture Decision Record, bản ghi quyết định kiến trúc) để không cãi lại sau.

## 3. Disagree and commit là gì?

- **Trước khi chốt**: phản đối rõ ràng, có lý lẽ.
- **Sau khi chốt**: làm hết sức, không làm chậm hay "đợi nó thất bại".
- **Có dữ liệu mới**: mở lại, có căn cứ.

## 4. Câu nói mẫu

> "Mình nghĩ cách này có rủi ro X khi tải cao. Mình có thể sai, bạn đã cân nhắc trường hợp đó chưa? Nếu chưa chắc, mình thử đo nhanh nửa ngày rồi quyết nhé?"

## Câu hỏi nối tiếp

- **Nếu bạn sai thì sao?** Kể một lần mình đổi ý vì lý lẽ của người khác; người phỏng vấn muốn thấy bạn không bảo thủ.
- **Điều gì ghi điểm?** Tách người khỏi vấn đề và biết khi nào nên leo thang.
- **Hai senior bất đồng Kafka hay RabbitMQ, bạn gỡ thế nào?** Chuyển từ "công nghệ nào tốt hơn" sang "yêu cầu là gì": thống nhất tiêu chí có trọng số, chấm điểm, spike đo thật nếu cần, ghi ADR kèm điều kiện xem lại.
- **Bẫy:** "Disagree and commit là im lặng cho qua." Nó yêu cầu phản đối công khai trước khi quyết định.

::::deep[Khi nào nên leo thang và leo thang thế nào]
Leo thang khi hai bên đã nêu đủ lý lẽ, quyết định ảnh hưởng ngoài phạm vi một PR (kiến trúc, chi phí, bảo mật), và bế tắc làm chậm việc. Cùng viết một trang: bối cảnh, hai phương án, trade-off, đề xuất của mỗi bên, rồi đưa cho tech lead hoặc architect. Leo thang cùng nhau, không phải "đi mách", giữ được quan hệ.
::::

::::deep[Gỡ bế tắc chọn công nghệ bằng bảng chấm điểm]
1. **Thống nhất tiêu chí và trọng số** trước khi nói tên công nghệ.
2. **Chấm điểm** từng phương án theo tiêu chí.
3. Chỗ còn tranh cãi thì **spike đo thật**.
4. Ghi **ADR** kèm **tín hiệu khách quan** để xem lại; chốt xong thì disagree and commit.

Ví dụ hệ thống xử lý đơn: thứ tự theo `order_id` (trọng số 3), replay để dựng lại read model (3), routing phức tạp (1), throughput 5K msg/s (2), team đã quen vận hành (2). Kafka thắng ở thứ tự theo key và replay; RabbitMQ thắng ở routing. Nhân trọng số ra tổng, ghi trong ADR: "xem lại nếu cần routing theo hơn 10 loại sự kiện hoặc team không có người vận hành Kafka". Hỏi cả chi phí vận hành thật: team đã chạy cụm nào trên production, có managed service không; mỗi hệ thống thêm vào là thêm on-call.
::::
