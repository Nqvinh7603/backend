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
### Định nghĩa vấn đề và ba cách giải quyết
Vấn đề là khoảng cách giữa điều một **stakeholder** (người liên quan) đang thấy và điều họ mong đợi. Có ba cách thu hẹp nó.

```mermaid
flowchart TD
  G["Khoảng cách: cảm nhận vs kỳ vọng"] --> A["Đổi thực tế (thường đắt nhất)"]
  G --> B["Đổi cảm nhận"]
  G --> C["Điều chỉnh kỳ vọng"]
```

### Phân tích thang máy quá tải bằng causal diagram
Hai thang máy quá tải mỗi sáng. **Causal diagram** (sơ đồ nhân quả) giúp so từng hướng, và giãn nhu cầu (demand) rẻ hơn tăng năng lực (capacity).

| Hướng | Chi phí | Thời gian |
| --- | --- | --- |
| Lắp thêm thang (capacity) | Rất cao | Tháng đến năm |
| Giãn giờ chấm công (demand) | Gần như 0 | Một tuần |
| Gương, TV ở sảnh (perception) | Thấp | Một ngày |

### Bảy bước giải quyết vấn đề
Bắt đầu bằng **problem statement**, một câu có stakeholder và con số, như "nhân viên chờ app 4 s (p99) lúc 9 giờ, mục tiêu dưới 800 ms".

- Định nghĩa vấn đề, phân rã không trùng không sót (MECE), bỏ nhánh phụ (80/20).
- Phân tích, lập kế hoạch, làm PoC, thực hiện và đo.
- So số trước và sau, giả thuyết sai thì phân rã lại.
- Trình bày kết luận trước, lý do sau (ADR, postmortem).

### 5 Whys tìm nguyên nhân gốc sửa được
Hỏi "vì sao" liên tiếp cho tới khi gặp thứ sửa được trong hệ thống, như ví dụ khách bị trừ tiền hai lần.

```mermaid
flowchart TD
  A["Hai bản ghi payment"] --> B["Client retry sau timeout 10 s"]
  B --> C["Cổng thanh toán mất 12 s"]
  C --> D["Không idempotency key, không unique"]
  D --> E["Gốc: giả định client không retry"]
```

### Checklist review thiết kế hệ phân tán
Hãy hỏi năm điểm sau khi thiết kế có queue hoặc nhiều service.

- Thứ tự (order): message đến sai thứ tự thì sao?
- Chạy lặp (duplication): xử lý hai lần thì sao?
- Quan hệ và chiều gọi: ai sở hữu dữ liệu, ai gọi ai?
- Độ lệch (consistency): sync hay async, chấp nhận lệch bao lâu?

### Ghi nhớ
- Có ba cách là đổi thực tế, đổi cảm nhận và điều chỉnh kỳ vọng.
- Problem statement luôn có stakeholder và con số.
- Đo từ phía người dùng trước khi tối ưu.
- Khi có sự cố, giảm thiệt hại trước, tìm nguyên nhân gốc sau.
### Điểm phỏng vấn
- Hệ thống quá tải lúc 9 giờ thì làm gì? → Đo, thử giãn tải rồi mới tăng capacity.
- Sếp bảo "thêm Redis" thì sao? → Coi đó là một phương án, hỏi mục tiêu và đo nút thắt.
- Causal diagram bổ sung gì cho 5 Whys? → Cho thấy mọi nhánh khi lỗi có nhiều nguyên nhân.
### Lỗi thường gặp
- Mở đầu cuộc họp bằng tên công nghệ mà chưa nêu vấn đề.
- Dừng 5 Whys ở "lỗi do người", chưa tới lỗ hổng hệ thống.
- Tối ưu query khi phần lớn thời gian nằm ở frontend.
::::

Sếp ghé bàn: "Báo cáo doanh thu chậm quá, em xem dùng Elasticsearch được không?" Câu này dễ nhận lời, vì nghe như một việc rõ ràng. Hai tuần nữa bạn sẽ có thêm một cụm máy phải vận hành, và có khi báo cáo vẫn chậm.

Người làm chuyện này rồi quay lại với một câu trả lời khác. Họ đo, thấy báo cáo tháng mất 45 giây. Họ hỏi kế toán, biết số liệu trễ một giờ cũng không sao. Thế là một bảng tổng hợp, cập nhật mỗi giờ, đưa báo cáo xuống dưới 5 giây mà không thêm hệ thống nào.

## Viết problem statement trước khi chọn công nghệ

Người đó có câu trả lời khác nhờ viết ra problem statement (phát biểu vấn đề), mất khoảng mười phút:

```text
Stakeholder: kế toán (xem hằng ngày), giám đốc tài chính (xem cuối tháng).
Thực tế:     báo cáo tháng mất 45 s, 3 ngày cuối tháng.
Kỳ vọng:     dưới 5 s; số liệu chậm tối đa 1 giờ là chấp nhận được (cần xác nhận).
Phạm vi:     chỉ báo cáo doanh thu.
Ràng buộc:   không thêm hệ thống mới trong quý này; dữ liệu trên PostgreSQL.
Giả định:    chậm do query (chưa đo), không do bước xuất Excel.
Câu hỏi thật: "dùng Elasticsearch" là phương án; mục tiêu là "báo cáo tháng dưới 5 s".
```

Hai dòng cuối quan trọng nhất. "Chậm do query" mới là đoán, nên việc tiếp theo là đo. Còn Elasticsearch chỉ là một trong vài phương án.

Khi có người mở đầu bằng tên một công nghệ, bạn không cần cãi. Hỏi "mình đang muốn con số nào thay đổi, và cho ai" là cuộc trao đổi quay về vấn đề thật. Cũng nên bắt AI làm vậy: yêu cầu nó viết phần này và liệt kê các điều chưa kiểm trước khi được đề xuất gì. Riêng lúc hệ thống đang có sự cố thì rollback trước rồi mới hỏi.

## Ba cách giải quyết: đổi hệ thống, cảm nhận hoặc kỳ vọng

Lấy ví dụ một toà nhà có hai thang máy, sáng nào cũng chen chúc và nhân viên bực mình. Lắp thêm thang thì mất cả năm và rất nhiều tiền. Có nơi cho giãn giờ vào làm từ 8:00 tới 9:30, gần như không tốn gì. Có nơi đặt gương và TV ở sảnh. Thang vẫn chậm y như cũ, mà lời than giảm hẳn, vì người ta có cái để nhìn.

```mermaid
flowchart LR
  P["Thực tế cảm nhận"] -- "khoảng cách = vấn đề" --> E["Thực tế kỳ vọng"]
  S1["Đổi thực tế"] -.-> P
  S2["Đổi cảm nhận"] -.-> P
  S3["Điều chỉnh kỳ vọng"] -.-> E
```

Phần mềm cũng có ba hướng đó. Thêm máy là hướng đầu. Dời batch sang giờ khác, đưa việc vào queue hay giới hạn tần suất là giãn tải, giống như giãn giờ vào làm. Hiện khung trang trước khi có dữ liệu, hay trả `202` kèm trạng thái công việc, là cải thiện cảm nhận, giống như đặt gương ở sảnh.

Mình thường thử giãn tải trước, rồi chỉnh phần cảm nhận, thêm máy sau cùng khi đã đo và thấy hai hướng kia không đủ. Nhớ rằng cảm nhận cũng đo được. API trả lời trong 800 ms mà màn hình trắng 3 giây thì người dùng nói "chậm" là đúng, và tối ưu query thêm nữa cũng không ai thấy.

## Dùng 5 Whys để tìm nguyên nhân gốc của sự cố

Sau một sự cố, 5 Whys là hỏi "vì sao" liên tiếp để đi từ triệu chứng về gốc. Con số 5 không quan trọng, chỗ dừng mới quan trọng. Dừng ở "bạn A quên kiểm tra" thì lần sau bạn B sẽ quên. Hỏi thêm một câu nữa, "vì sao quên mà vẫn lên được production", là ra những thứ sửa được: thiếu một test, thiếu ràng buộc unique, không có cảnh báo.

Cách này đi theo một đường thẳng. Khi lỗi cần hai ba điều kiện cùng xảy ra, vẽ sơ đồ nhân quả (causal diagram) ra giấy sẽ thấy đủ các nhánh, và thường chỉ cần cắt một nhánh rẻ nhất.

## Checklist review thiết kế có queue và nhiều service

Hệ thống nhiều service thường gặp lại vài kiểu lỗi giống nhau, nên trước khi duyệt mình hỏi về thứ tự, chạy lặp, chủ dữ liệu, chiều gọi và độ lệch. Message huỷ đơn tới trước message tạo đơn thì sao? Worker chạy lại lần hai thì sao? Có hai service cùng ghi một bảng không? A gọi B rồi B gọi ngược lại A? Vừa ghi xong đọc ở replica thì thấy gì?

Hỏi mấy câu này tốn vài phút trong buổi review. Danh sách rút gọn ở phần tóm lược đầu bài, chép vào template PR của team là dùng được.

## Bài tập

### Bài 1: Dùng 5 Whys cho job gửi trùng ba email

Job nhắc lịch gửi cho khách ba email giống nhau trong một đêm. Hỏi "vì sao" cho tới khi gặp thứ sửa được trong hệ thống.

::::deep[Lời giải Bài 1]
- Vì sao gửi ba lần? Có ba pod, pod nào cũng chạy job.
- Vì sao pod nào cũng chạy? `@Scheduled` chạy trên mọi instance, và tuần trước hệ thống tự tăng từ 1 lên 3 pod.
- Vì sao không ai thấy trước? Môi trường test chỉ có 1 pod.
- Vì sao job không tự chống trùng? Lúc viết, mọi người ngầm coi là chỉ có một instance, và không ghi điều đó ở đâu cả.

Gốc là giả định không được ghi ra. Sửa bằng hai lớp: khoá cho job để mỗi lần chỉ một pod chạy (ShedLock), và đánh dấu đã gửi theo `reminder_id` với ràng buộc unique, để lỡ chạy lại cũng không sao. Rồi thêm câu "chạy trên nhiều instance thì sao" vào danh sách review.
::::

### Bài 2: Chọn cách xử lý app chậm lúc 9 giờ sáng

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
