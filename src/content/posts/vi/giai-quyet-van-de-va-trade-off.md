---
title: "Giải quyết vấn đề như senior: định nghĩa, causal diagram, 5 Whys và checklist"
description: "Sếp bảo xem dùng Elasticsearch cho báo cáo chậm, cuối cùng một bảng tổng hợp là xong. Cách hỏi ra vấn đề thật trước khi bàn công nghệ, ba hướng để xử lý nó, và hỏi \"vì sao\" tới đâu thì dừng."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [problem-solving, root-cause-analysis, critical-thinking, five-whys, causal-diagram]
---

> Cụm bài **Giải quyết vấn đề và trade-off**: **1. Giải quyết vấn đề** · [2. Phân tích trade-off](/posts/phan-tich-trade-off-nhu-senior)

:::summary
Vấn đề là khoảng cách giữa cái một người đang thấy và cái họ mong, nên trước hết hãy hỏi người đó là ai và họ mong con số nào. Có ba cách thu hẹp nó: đổi hệ thống, đổi cách người ta cảm nhận, hoặc chỉnh lại kỳ vọng, và cách đầu thường đắt nhất. Khi có sự cố, hỏi "vì sao" tới lúc gặp thứ sửa được trong hệ thống.
:::

::::sheet
### Vấn đề là gì
Vấn đề là **khoảng cách** giữa thực tế một **stakeholder** (người liên quan) cảm nhận và thực tế họ kỳ vọng. Nên có ba cách đóng khoảng cách, không phải một.

```mermaid
flowchart TD
  G["Khoảng cách: cảm nhận vs kỳ vọng"] --> A["Đổi thực tế (thường đắt nhất)"]
  G --> B["Đổi cảm nhận"]
  G --> C["Điều chỉnh kỳ vọng"]
```

### Case thang máy giờ cao điểm
Hai thang quá tải mỗi sáng. Phân rã bằng **causal diagram** (sơ đồ nhân quả) rồi so chi phí từng lá: san **demand** rẻ hơn hẳn tăng **capacity**.

| Hướng | Chi phí | Thời gian |
| --- | --- | --- |
| Lắp thêm thang (capacity) | Rất cao | Tháng đến năm |
| Giãn giờ chấm công (demand) | Gần như 0 | Một tuần |
| Gương, TV ở sảnh (perception) | Thấp | Một ngày |

### Bảy bước giải quyết
Bắt đầu bằng **problem statement**: một câu, có stakeholder, có con số, như "p99 4 s lúc 9–10 giờ, mục tiêu < 800 ms". Kết thúc bằng kiểm chứng bằng dữ liệu.

- Định nghĩa → phân rã (MECE) → bỏ nhánh phụ (80/20)
- Phân tích, kế hoạch → thực hiện, đo, làm PoC
- Kiểm chứng số trước/sau; giả thuyết sai thì phân rã lại
- Trình bày top-down: ADR, postmortem

### 5 Whys đến gốc sửa được
Hỏi "vì sao" lặp lại tới thứ **sửa được ở mức hệ thống**. Ví dụ khách bị trừ tiền hai lần:

```mermaid
flowchart TD
  A["Hai bản ghi payment"] --> B["Client retry sau timeout 10 s"]
  B --> C["Cổng thanh toán mất 12 s"]
  C --> D["Không idempotency key, không unique"]
  D --> E["Gốc: giả định client không retry"]
```

### Checklist review hệ phân tán
Review thiết kế dùng queue hay nhiều service bằng năm câu hỏi:

- **Order**: thứ tự có được đảm bảo?
- **Duplication**: chạy hai lần thì sao?
- **Relationship, direction**: ai sở hữu dữ liệu, ai gọi ai?
- **Consistency**: sync hay async, chấp nhận lệch bao lâu?

### Ghi nhớ
- Ba cách: đổi thực tế, đổi cảm nhận, điều chỉnh kỳ vọng.
- Problem statement luôn có stakeholder và con số.
- Đo từ góc người dùng trước khi tối ưu.
- Sự cố: giảm thiệt hại ngay, sửa tận gốc sau.
### Điểm phỏng vấn
- Hệ thống quá tải lúc 9 giờ? → Đo trước, thử san demand trước tăng capacity.
- Sếp bảo "thêm Redis"? → Coi là phương án; hỏi mục tiêu, đo nút thắt.
- Causal diagram thêm gì cho 5 Whys? → Thấy mọi nhánh khi nhiều nguyên nhân.
### Lỗi thường gặp
- Câu đầu tiên cuộc họp là tên công nghệ, không phải vấn đề.
- 5 Whys dừng ở "lỗi do người" thay vì lỗ hổng hệ thống.
- Tối ưu query backend khi thời gian thật nằm ở frontend.
::::

Sếp ghé bàn: "Báo cáo doanh thu chậm quá, em xem dùng Elasticsearch được không?" Câu này dễ nhận lời, vì nghe như một việc rõ ràng. Hai tuần nữa bạn sẽ có thêm một cụm máy phải nuôi, và có khi báo cáo vẫn chậm.

Người làm chuyện này rồi quay lại với một câu trả lời khác. Họ đo, thấy báo cáo tháng mất 45 giây. Họ hỏi kế toán, biết số liệu trễ một giờ cũng không sao. Thế là một bảng tổng hợp, cập nhật mỗi giờ, đưa báo cáo xuống dưới 5 giây mà không thêm hệ thống nào.

## Viết ra trước khi bàn công nghệ

Khác biệt nằm ở mấy dòng này, viết trong mười phút:

```text
Stakeholder: kế toán (xem hằng ngày), giám đốc tài chính (xem cuối tháng).
Thực tế:     báo cáo tháng mất 45 s, 3 ngày cuối tháng.
Kỳ vọng:     dưới 5 s; số liệu chậm tối đa 1 giờ là chấp nhận được (cần xác nhận).
Phạm vi:     chỉ báo cáo doanh thu.
Ràng buộc:   không thêm hệ thống mới trong quý này; dữ liệu trên PostgreSQL.
Giả định:    chậm do query (chưa đo), không do bước xuất Excel.
Câu hỏi thật: "dùng Elasticsearch" là phương án; mục tiêu là "báo cáo tháng dưới 5 s".
```

Hai dòng cuối đáng tiền nhất. "Chậm do query" mới là đoán, nên việc tiếp theo là đo. Còn Elasticsearch được xếp lại đúng chỗ của nó, là một phương án trong vài phương án.

Khi có người mở đầu bằng tên một công nghệ, bạn không cần cãi. Hỏi "mình đang muốn con số nào thay đổi, và cho ai" là câu chuyện tự quay về. Cũng nên bắt AI làm vậy: yêu cầu nó viết phần này và liệt kê các điều chưa kiểm trước khi được đề xuất gì. Chỉ có lúc hệ thống đang cháy thì khoan, rollback đã rồi hỏi sau.

## Hai cái thang máy

Một toà nhà có hai thang máy, sáng nào cũng chen chúc và nhân viên bực mình. Lắp thêm thang thì mất cả năm và rất nhiều tiền. Có nơi cho giãn giờ vào làm từ 8:00 tới 9:30, gần như không tốn gì. Có nơi đặt gương và TV ở sảnh. Thang vẫn chậm y như cũ, mà lời than giảm hẳn, vì người ta có cái để nhìn.

```mermaid
flowchart LR
  P["Thực tế cảm nhận"] -- "khoảng cách = vấn đề" --> E["Thực tế kỳ vọng"]
  S1["Đổi thực tế"] -.-> P
  S2["Đổi cảm nhận"] -.-> P
  S3["Điều chỉnh kỳ vọng"] -.-> E
```

Phần mềm cũng có ba hướng đó. Thêm máy là hướng đầu. Dời batch sang giờ khác, đưa việc vào queue hay giới hạn tần suất là giãn giờ vào làm. Hiện khung trang trước khi có dữ liệu, hay trả `202` kèm trạng thái công việc, là cái gương ở sảnh.

Mình thường thử giãn tải trước, rồi chỉnh phần cảm nhận, thêm máy sau cùng khi đã đo và thấy hai hướng kia không đủ. Nhớ rằng cảm nhận cũng đo được. API trả lời trong 800 ms mà màn hình trắng 3 giây thì người dùng nói "chậm" là đúng, và tối ưu query thêm nữa cũng không ai thấy.

## Hỏi vì sao, và biết chỗ dừng

Sau một sự cố, 5 Whys là hỏi "vì sao" liên tiếp để đi từ triệu chứng về gốc. Con số 5 không quan trọng, chỗ dừng mới quan trọng. Dừng ở "bạn A quên kiểm tra" thì lần sau bạn B sẽ quên. Hỏi thêm một câu nữa, "vì sao quên mà vẫn lên được production", là ra những thứ sửa được: thiếu một test, thiếu ràng buộc unique, không có cảnh báo.

Cách này đi theo một đường thẳng. Khi lỗi cần hai ba điều kiện cùng xảy ra, vẽ sơ đồ nhân quả (causal diagram) ra giấy sẽ thấy đủ các nhánh, và thường chỉ cần cắt một nhánh rẻ nhất.

## Năm chữ để soi một thiết kế có queue

Hệ thống nhiều service hay hỏng theo vài kiểu quen mặt, nên trước khi duyệt mình hỏi về thứ tự, chạy lặp, chủ dữ liệu, chiều gọi và độ lệch. Message huỷ đơn tới trước message tạo đơn thì sao? Worker chạy lại lần hai thì sao? Có hai service cùng ghi một bảng không? A gọi B rồi B gọi ngược lại A? Vừa ghi xong đọc ở replica thì thấy gì?

Hỏi mấy câu này tốn vài phút trong buổi review. Danh sách đầy đủ ở phần tóm lược đầu bài, chép vào template PR của team là dùng được.

## Bài tập

### Bài 1: Ba email trong một đêm

Job nhắc lịch gửi cho khách ba email giống nhau trong một đêm. Hỏi "vì sao" cho tới khi gặp thứ sửa được trong hệ thống.

::::deep[Lời giải Bài 1]
- Vì sao gửi ba lần? Có ba pod, pod nào cũng chạy job.
- Vì sao pod nào cũng chạy? `@Scheduled` chạy trên mọi instance, và tuần trước hệ thống tự tăng từ 1 lên 3 pod.
- Vì sao không ai thấy trước? Môi trường test chỉ có 1 pod.
- Vì sao job không tự chống trùng? Lúc viết, mọi người ngầm coi là chỉ có một instance, và không ghi điều đó ở đâu cả.

Gốc là giả định không được ghi ra. Sửa bằng hai lớp: khoá cho job để mỗi lần chỉ một pod chạy (ShedLock), và đánh dấu đã gửi theo `reminder_id` với ràng buộc unique, để lỡ chạy lại cũng không sao. Rồi thêm câu "chạy trên nhiều instance thì sao" vào danh sách review.
::::

### Bài 2: App chậm lúc 9 giờ sáng

Người dùng than app chậm khoảng 8:45 tới 9:30 mỗi sáng. AI đề xuất tăng gấp đôi số pod. Đưa ra ít nhất một phương án cho mỗi hướng ở phần thang máy, và nói khi nào tăng pod là đúng.

::::deep[Lời giải Bài 2]
Thêm năng lực: đánh index cho query nặng nhất, tăng pod hoặc connection pool.

Giãn tải: dời batch đang chạy lúc 9:00 sang giờ khác, cho thời hạn cache lệch nhau một chút để không hết hạn cùng lúc, giới hạn những client gọi dồn dập.

Cảm nhận: hiện khung trang trước, tải phần quan trọng trước.

Đo rồi mới chọn. CPU của pod 90% mà query vẫn nhanh thì tăng pod là đúng. Nghẽn ở database thì thêm pod chỉ làm nó nghẽn hơn. Còn nếu một batch lúc 9:00 chiếm phần lớn tải, dời nó đi là xong và gần như không mất gì.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| stakeholder | /ˈsteɪk.hoʊl.dər/ | bên liên quan | "Before proposing anything, I'd ask which stakeholder owns this problem." |
| problem statement | /ˈprɑː.bləm ˈsteɪt.mənt/ | phát biểu vấn đề | "Let me write a one-line problem statement with a number in it." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "The root cause was a wrong assumption, not the slow gateway." |
| causal diagram | /ˈkɔː.zəl ˈdaɪ.ə.ɡræm/ | sơ đồ nhân quả | "I drew a causal diagram to separate capacity from demand." |
| assumption | /əˈsʌmp.ʃən/ | giả định | "One assumption I want to validate is that clients never retry." |
| load levelling | /loʊd ˈlev.əl.ɪŋ/ | san tải | "A queue gives us load levelling during the morning peak." |
| first principles | /fɜːrst ˈprɪn.sə.pəlz/ | nguyên lý cơ bản | "From first principles, one disk can't serve that many random reads." |
| bottleneck | /ˈbɑː.t̬əl.nek/ | nút thắt cổ chai | "We measured end to end to find the real bottleneck." |
| mitigate | /ˈmɪt̬.ə.ɡeɪt/ | giảm thiểu | "First we mitigate by rolling back, then we look for the root cause." |
| blameless postmortem | /ˈbleɪm.ləs ˌpoʊstˈmɔːr.t̬əm/ | postmortem không đổ lỗi | "In a blameless postmortem, we ask why the system allowed the mistake." |
