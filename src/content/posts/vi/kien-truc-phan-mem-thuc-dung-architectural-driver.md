---
title: "Kiến trúc phần mềm thực dụng: architectural driver, vai trò kiến trúc sư và quyết định theo bối cảnh"
description: "Bốn người, hai tháng, chưa tới 10 request mỗi giây, và có người muốn sáu microservice trên Kubernetes. Cách hỏi ra những con số quyết định kiến trúc, và làm bản đơn giản mà sau này vẫn tách được."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [software-architecture, architectural-drivers, quality-attributes, pragmatism, architect-role]
---

:::summary
Kiến trúc nên đến từ những thứ ép nó: việc phải làm, thời hạn và tiền, công nghệ bắt buộc, và mức tốt cần đạt tính bằng con số. Siết một thứ thì thứ khác phải nhường. Thành phần nào không có gì ép thì bỏ, nhưng giữ ranh giới module cho chặt để sau này còn tách được.
:::

::::sheet
### Bốn nhóm architectural driver
Kiến trúc chọn theo **architectural driver**: những thứ buộc nó có hình dạng này chứ không phải hình dạng khác. Nhóm hay bị quên nhất là **quality attribute**.

- **Functional**: hệ thống phải làm gì
- **Business constraint**: deadline, người, tiền, luật (GDPR)
- **Technical constraint**: nền tảng có sẵn, ngôn ngữ bắt buộc
- **Quality attribute**: tốt đến mức nào, ví dụ 99,5%

### Driver kéo nhau
Các driver **nối với nhau**: được cái này thì phải nhường cái kia. MVP sớm hơn một tháng cùng nguồn lực thì phải cắt tính năng.

```mermaid
flowchart TD
  F["Phạm vi tính năng"] --- T["Deadline"]
  T --- Q["Quality attribute"]
  Q --- R["Hạ tầng và ngân sách"]
  R --- F
```

### Mỗi số 9 đắt gấp mấy
Mỗi "số 9" availability thêm vào giảm downtime cho phép đi **10 lần**. Downtime = (1 − availability) × tổng thời gian.

| Availability | Downtime mỗi tháng | Thường cần |
| --- | --- | --- |
| 99% | ≈ 7,2 giờ | Một instance |
| 99,5% | ≈ 3,6 giờ | Backup tốt, deploy ngoài giờ |
| 99,9% | ≈ 43 phút | ≥ 2 instance, DB failover |
| 99,99% | ≈ 4,3 phút | Failover vài giây, on-call 24/7 |

### Thực dụng mà giữ cửa mở
Giải bài toán **đang có hoặc sắp có** bằng số liệu thật, không theo "năm sau có thể cần". Nhưng giữ **ranh giới module** rõ để sau tách được.

```mermaid
flowchart TD
  A["MVP gọn trong vài tuần"] --> B["Khách thật, traffic thật"]
  B --> C["Sửa vấn đề đo được"]
  C --> D["Module chặt, dữ liệu riêng"]
  D -->|"chạm ngưỡng kích hoạt"| E["Tách module ra"]
```

### Kiến trúc sư hiện đại
Không còn ngồi tháp ngà vẽ sơ đồ: kiến trúc sư **code cùng, quyết định cùng, chịu hậu quả cùng**; nhiều khi là một chức năng trong team hơn là chức danh.

- Keo nối giữa dev, tester và business
- Hiểu domain, đủ rộng để ghép các mảnh
- Ghi lý do quyết định, kể cả phương án bỏ
- Dám nói "dừng" khi quyết định đi sai

### Case: SaaS phòng khám
Gom driver vào một bảng rồi **đọc ra kiến trúc**. Ở đây mọi driver chỉ về một hướng: một deployment unit chia module chặt, hạ tầng managed.

| Driver | Giá trị | Đọc ra |
| --- | --- | --- |
| Deadline | 2 tháng | Không dựng nền tảng phân tán |
| Luật | Dữ liệu y tế ở EU | Mã hoá, audit log, region EU |
| Availability | 99,5% | Một zone, backup tốt là đủ |
| Tải | Đỉnh ~7 RPS | Một instance, một PostgreSQL |

### Ghi nhớ
- Hỏi stakeholder con số, không chỉ danh sách tính năng.
- Quality attribute quyết định hình dạng kiến trúc.
- Không ai tối ưu được mọi quality attribute; chọn vài cái.
- Ranh giới module bền khi khớp ranh giới team (Conway).
### Điểm phỏng vấn
- 99,9% được down bao lâu? → Khoảng 8,8 giờ mỗi năm, 43 phút mỗi tháng.
- PM muốn MVP sớm hơn một tháng? → Được, nhưng cắt tính năng; đưa bảng hệ quả.
- Đơn giản mà không đóng cửa tương lai? → Module chặt, ghi ngưỡng kích hoạt để tách.
### Lỗi thường gặp
- Chạy theo hype microservices, Kubernetes khi không driver nào đòi hỏi.
- Gật đầu "thêm một số 9" mà không đổi deadline hay phạm vi.
- Áp một pattern tốt cho mọi nơi mà không chỉ ra được driver.
::::

Team bốn người nhận làm phần mềm cho mấy phòng khám ở châu Âu, đang quản lý lịch hẹn bằng bảng tính. Hạn hai tháng. Ngay buổi đầu có người vẽ sáu microservice trên Kubernetes, "để sau này scale", và cả team thấy hợp lý. Hết hai tháng vẫn chưa có bản nào cho khách dùng thử.

Trong buổi họp đó không ai hỏi một con số nào.

## Hỏi tới khi ra số

Có bao nhiêu người dùng? Ba tới năm phòng khám, chừng 100 nhân viên, mỗi người khoảng 200 thao tác một ngày. Vậy là 20.000 request một ngày, chia cho tám tiếng làm việc ra 0,7 mỗi giây. Lấy đỉnh gấp mười thì được 7. Một instance với một PostgreSQL gánh thoải mái.

Được phép ngừng bao lâu? Khách chấp nhận 99,5%, tức khoảng 3,6 giờ mỗi tháng. Một zone với backup tốt là đủ. Dữ liệu y tế thì phải nằm ở EU và theo GDPR, nên cần mã hoá, audit log, và chọn region từ đầu.

Những thứ ép kiến trúc thành hình này gọi là architectural driver. Sách vở chia bốn nhóm: việc hệ thống phải làm, ràng buộc kinh doanh như hạn và tiền, ràng buộc kỹ thuật như "phải viết bằng Java", và quality attribute, tức là phải tốt tới mức nào. Nhóm cuối hay bị sót nhất, vì khách nói "nhanh" với "ổn định" rồi mọi người gật đầu. Cứ hỏi tiếp cho tới khi có câu kiểu "báo cáo không quá 7 giây lúc cao điểm". Cùng mười tính năng, tuỳ con số ở nhóm này mà chạy trên một server hay phải trải ra ba region.

Đọc lại một lượt thì không driver nào đòi sáu service cả. Bản nên làm là một ứng dụng deploy một cục, chia năm module theo nghiệp vụ, một PostgreSQL thuê sẵn, mỗi module một schema.

## Thêm một số 9 tốn những gì

Các driver kéo nhau. Lấy một kế hoạch 10 tính năng, 3 tháng, availability 99%. Khách muốn có sớm một tháng thì bớt tính năng. Khách thêm một tính năng bắt buộc thì dời hạn.

Còn khi khách bảo "cho lên 99,9% nhé", nghe như sửa một chữ số. Thời gian được ngừng tụt từ 7,2 giờ xuống 43 phút mỗi tháng. Muốn vậy phải có ít nhất hai instance, database tự chuyển sang bản dự phòng, và deploy không dừng máy. Lên 99,99% thì chỉ còn 4,3 phút, không ai kịp mở laptop, nên mọi thứ phải tự chuyển trong vài giây và có người trực ngày đêm.

Nói những câu đó ra trước khi nhận lời là việc của kiến trúc sư, dù trong team có ai mang chức danh ấy hay không. Đừng trả lời "không được". Hãy nói được, kèm cái giá, rồi để khách chọn.

## Đơn giản mà không tự nhốt mình

Làm đơn giản trước rất dễ trượt thành làm ẩu. Module nào cũng đọc bảng của module khác thì tới lúc cần tách, gỡ ra còn mệt hơn viết lại. Vậy nên có một thứ mình không tiết kiệm là ranh giới: module gọi nhau qua interface, không ai đụng schema của ai.

Rồi ghi ra khi nào sẽ xem lại, ví dụ "hơn 300 phòng khám, hoặc có team thứ hai". Câu đó nằm trong ADR, một trang ghi quyết định kèm phương án đã bỏ và lý do. Nhờ nó mà nửa năm sau, có người nhắc lại Kubernetes thì cả team nhìn vào con số thay vì cãi lại từ đầu. Khi số đo cho thấy một module cần scale hoặc deploy riêng thì tách nó ra. "Công ty khác cũng dùng" thì chưa đủ.

AI soạn bảng driver và ADR khá nhanh. Có điều nó hay điền "hiệu năng cao" vào chỗ đáng lẽ là một con số, gặp ô như vậy thì quay lại hỏi khách.

Muốn tập cân giữa hai phương án thì đọc tiếp [phân tích trade-off như senior](https://steelreed.com/posts/phan-tich-trade-off-nhu-senior/).

## Bài tập

### Bài 1: Driver đổi giữa chừng

Làm được một tháng thì có chuỗi 80 phòng khám muốn ký, đòi 99,9%, hạn giữ nguyên. AI đề xuất "tách 5 microservice để chịu tải". Bạn đánh giá thế nào và nói gì với phía kinh doanh?

::::deep[Lời giải Bài 1]
Tính tải mới trước: khoảng 85 phòng khám × 20 nhân viên × 200 thao tác là 340.000 request một ngày, đỉnh chừng 120 mỗi giây. Một monolith vẫn gánh được, nên tải không phải lý do để tách.

Thứ thật sự đổi kiến trúc là 99,9%, tức 43 phút mỗi tháng. Cần ít nhất 2 instance không giữ trạng thái ở 2 zone, PostgreSQL có bản dự phòng tự chuyển, deploy lần lượt từng instance, migration theo kiểu thêm trước xoá sau, cảnh báo và người trực.

Với phía kinh doanh, đưa hai lựa chọn. Giữ hạn thì bản đầu còn 3 module là đặt lịch, điều trị, hoá đơn, còn kê đơn và đồng bộ hồ sơ sang đợt sau. Muốn đủ 5 module thì dời một tháng. Cả hai đều kèm phần chi phí hạ tầng tăng thêm. Chọn xong thì ghi thành ADR.
::::

### Bài 2: Tìm thành phần thừa

Lấy dự án bạn đang làm, viết bảng driver có con số, rồi chỉ ra một thành phần không driver nào đòi.

::::deep[Gợi ý lời giải Bài 2]
Hay gặp: Redis làm cache khi bảng có 20.000 dòng và p95 đã là 40 ms; Kafka chỉ để gửi email, trong khi một bảng outbox và một job định kỳ là đủ; Kubernetes cho đúng một service một instance.

Với từng thành phần, hỏi: gỡ nó ra thì driver nào bị vi phạm? Không chỉ ra được thì gỡ.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| architectural driver | /ˌɑːr.kɪˈtek.tʃɚ.əl ˈdraɪ.vɚ/ | yếu tố định hình kiến trúc | "Let's list the architectural drivers before we pick a style." |
| business constraint | /ˈbɪz.nɪs kənˈstreɪnt/ | giới hạn từ phía kinh doanh | "The two-month deadline is our hardest business constraint." |
| quality attribute | /ˈkwɑː.lə.ti ˈæt.rɪ.bjuːt/ | thuộc tính chất lượng | "Availability is the quality attribute that shapes this design most." |
| trade-off | /ˈtreɪd.ɑːf/ | đánh đổi | "Moving the deadline earlier means trading off scope." |
| silver bullet | /ˈsɪl.vɚ ˈbʊl.ɪt/ | giải pháp vạn năng | "Microservices aren't a silver bullet; they solve a team-scaling problem." |
| pragmatic | /præɡˈmæt.ɪk/ | thực dụng | "A pragmatic first version is a modular monolith on managed Postgres." |
| holistic | /hoʊˈlɪs.tɪk/ | toàn diện | "Architecture is holistic: code, infra, testing, release and security." |
| keep options open | /kiːp ˈɑːp.ʃənz ˈoʊ.pən/ | giữ lựa chọn mở | "Clear module boundaries keep our options open." |
| removability | /rɪˌmuː.vəˈbɪl.ə.ti/ | khả năng gỡ bỏ | "I optimise for removability so a bad idea is cheap to drop." |
| Conway's law | /ˈkɑːn.weɪz lɑː/ | định luật Conway | "Because of Conway's law, I align module boundaries with teams." |

---

Tham khảo: sách *Master Software Architecture: A Pragmatic Guide* của Maciej "MJ" Jedrzejewski (2024). Phần ước lượng, bảng availability, bài tập và lời giải không lấy từ sách.
