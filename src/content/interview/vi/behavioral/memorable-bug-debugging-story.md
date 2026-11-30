---
title: "Kể về một bug bạn nhớ nhất từng debug. Bạn tiếp cận nó thế nào?"
level: mid
access: pro
order: 220
subtopic: project-stories
tags: [debugging, behavioral, star]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, transaction-gay-hai-va-cach-tim]
related: [incident-response-first-15-minutes, blameless-postmortem-action-items, ramp-up-on-existing-codebase]
---

## Trả lời ngắn

Người phỏng vấn chấm **cách bạn suy luận**, không chấm độ "ly kỳ" của bug. Chọn một bug **khó tái hiện** (chỉ xảy ra trên production, theo tải, theo thời gian) rồi kể theo **STAR**: bối cảnh và ảnh hưởng → bạn **thu hẹp** vấn đề thế nào (dữ liệu, giả thuyết, thí nghiệm) → **nguyên nhân gốc** → sửa gì và **làm gì để nó không quay lại**. Có số liệu ở đầu và cuối câu chuyện.

## 1. Chọn bug nào để kể?

- **Nên**: race condition, leak bộ nhớ hay connection, lỗi chỉ xuất hiện khi chạy nhiều instance, lỗi múi giờ, cache trả dữ liệu cũ.
- **Không nên**: typo, NullPointerException đọc stack trace là thấy, bug mà người khác tìm ra.
- Bug phải có **chỗ bạn ra quyết định**: chọn giả thuyết, chọn công cụ, chọn cách sửa.

## 2. Phần "cách tiếp cận" cần có những bước nào?

1. **Ổn định hệ thống trước**: rollback, tắt feature flag, tăng tài nguyên tạm thời.
2. **Thu thập dữ kiện**: log theo traceId, metric quanh thời điểm lỗi, thay đổi gần nhất (deploy, config, dữ liệu).
3. **Tái hiện**: ở local hoặc staging, bằng test, bằng tải giả lập.
4. **Thu hẹp bằng thí nghiệm**: mỗi lần loại một nửa khả năng (`git bisect`, tắt từng thành phần).
5. **Sửa nguyên nhân gốc** kèm **test tái hiện**; thêm alert hoặc guard để lần sau phát hiện sớm.

## 3. Câu trả lời mẫu

> "Service thanh toán thỉnh thoảng trừ tiền hai lần, khoảng 3 đơn mỗi ngày trên 200 nghìn. Log cho thấy hai request cùng `orderId` cách nhau 40 ms, đến từ hai pod. Mình nghi client retry khi timeout. Mình dựng lại ở staging bằng cách cho gateway timeout 1 giây và làm chậm DB: tái hiện được trong 10 phút. Code kiểm tra 'đã thanh toán chưa' rồi mới ghi, hai pod cùng thấy 'chưa'. Mình thêm unique constraint trên `idempotency_key` và xử lý lỗi trùng thành trả kết quả cũ, kèm test bắn song song. Từ đó số đơn trừ trùng là 0; mình thêm alert đếm lỗi trùng key để biết client nào retry bất thường."

## Tóm tắt

- Chọn bug khó tái hiện, có chỗ bạn ra quyết định.
- Kể theo STAR, có số liệu ảnh hưởng và kết quả.
- Ổn định → dữ kiện → tái hiện → thu hẹp → sửa gốc.
- Kết bằng việc chặn tái diễn: test, constraint, alert.

## Câu hỏi nối tiếp

- **Không tái hiện được thì sao?** Thêm log hoặc metric có mục tiêu quanh giả thuyết, deploy, chờ lần sau; nói rõ đã làm thế.
- **Nếu làm lại bạn đổi gì?** Một bài học thật: lẽ ra thêm idempotency từ thiết kế, lẽ ra đọc metric DB sớm hơn.
- **Bẫy:** "Em sửa xong trong 5 phút." Người nghe sẽ nghĩ bug dễ hoặc bạn đoán mò; họ cần thấy quá trình loại trừ.

::::deep[Bộ công cụ nên nhắc tên khi kể (đúng với Java/Spring)]
- **Log và trace**: tìm theo traceId trên Kibana/Loki, xem span chậm trên Tempo/Jaeger.
- **JVM**: `jcmd <pid> Thread.print` khi treo, `jcmd <pid> GC.heap_dump` khi nghi leak, Java Flight Recorder (`jcmd <pid> JFR.start duration=60s`) khi CPU cao.
- **Database**: `EXPLAIN ANALYZE`, `pg_stat_activity` (transaction treo `idle in transaction`), `SHOW ENGINE INNODB STATUS` (deadlock gần nhất).
- **Git**: `git bisect start; git bisect bad; git bisect good v1.4.0` để tìm commit gây lỗi; `git bisect run ./test.sh` tự động hoá.
- **Tái hiện race**: test nhiều thread xuất phát cùng lúc bằng `CountDownLatch`, chạy lặp hàng trăm lần; Testcontainers để có DB thật thay vì H2.

Nhắc công cụ cụ thể cho thấy bạn đã thật sự làm, nhưng chỉ nhắc cái bạn dùng được khi bị hỏi sâu.
::::
