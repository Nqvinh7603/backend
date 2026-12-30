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
**Architectural driver** là những yêu cầu và ràng buộc quyết định kiến trúc của hệ thống. Nhóm hay bị quên nhất là **quality attribute**.

- Functional requirement là việc hệ thống phải làm
- Business constraint gồm deadline, số người, ngân sách, luật (GDPR)
- Technical constraint gồm nền tảng có sẵn, ngôn ngữ bắt buộc
- Quality attribute là mức chất lượng cần đạt, ví dụ availability 99,5%

### Các architectural driver ràng buộc lẫn nhau
Khi một driver thay đổi thì driver khác phải đổi theo. Muốn có MVP sớm hơn một tháng mà không thêm người thì phải cắt tính năng.

```mermaid
flowchart TD
  F["Phạm vi tính năng"] --- T["Deadline"]
  T --- Q["Quality attribute"]
  Q --- R["Hạ tầng và ngân sách"]
  R --- F
```

### Downtime cho phép theo mức availability
Thêm một số 9 vào availability thì downtime cho phép giảm 10 lần. Công thức là downtime = (1 − availability) × tổng thời gian.

| Availability | Downtime mỗi tháng | Thường cần |
| --- | --- | --- |
| 99% | ≈ 7,2 giờ | Một instance |
| 99,5% | ≈ 3,6 giờ | Backup tốt, deploy ngoài giờ |
| 99,9% | ≈ 43 phút | ≥ 2 instance, DB failover |
| 99,99% | ≈ 4,3 phút | Failover vài giây, on-call 24/7 |

### Làm modular monolith trước, tách service sau
Hãy giải bài toán đang có hoặc sắp có, dựa trên số liệu thật. Đồng thời giữ **ranh giới module** rõ ràng để sau này tách được.

```mermaid
flowchart TD
  A["MVP gọn trong vài tuần"] --> B["Khách thật, traffic thật"]
  B --> C["Sửa vấn đề đo được"]
  C --> D["Module chặt, dữ liệu riêng"]
  D -->|"chạm ngưỡng kích hoạt"| E["Tách module ra"]
```

### Vai trò của kiến trúc sư phần mềm
Kiến trúc sư viết code, ra quyết định và chịu trách nhiệm về kết quả cùng team. Nhiều team có người làm vai trò này mà không có chức danh riêng.

- Giúp dev, tester và phía kinh doanh hiểu nhau
- Hiểu domain và nhìn được toàn bộ hệ thống
- Ghi lý do và phương án đã bỏ vào **ADR**
- Đề nghị dừng khi thấy quyết định đã sai

### Ví dụ chọn kiến trúc cho SaaS phòng khám
Ghi các driver vào một bảng rồi suy ra kiến trúc. Các con số này dẫn tới một ứng dụng deploy một khối, chia module rõ ràng, dùng PostgreSQL managed.

| Driver | Giá trị | Kết luận |
| --- | --- | --- |
| Deadline | 2 tháng | Không dựng nền tảng phân tán |
| Luật | Dữ liệu y tế ở EU | Mã hoá, audit log, region EU |
| Availability | 99,5% | Một zone, backup tốt là đủ |
| Tải | Đỉnh ~7 RPS | Một instance, một PostgreSQL |

### Ghi nhớ
- Hỏi stakeholder con số, không chỉ danh sách tính năng.
- Quality attribute quyết định hình dạng kiến trúc.
- Không ai tối ưu được mọi quality attribute; chọn vài cái.
- Ranh giới module dễ giữ khi khớp với ranh giới team (định luật Conway).
### Điểm phỏng vấn
- Availability 99,9% cho phép ngừng bao lâu? → Khoảng 8,8 giờ mỗi năm, 43 phút mỗi tháng.
- PM muốn có MVP sớm hơn một tháng thì trả lời thế nào? → Đồng ý, kèm danh sách tính năng phải cắt.
- Làm sao để bản đơn giản sau này vẫn tách được? → Giữ ranh giới module và ghi trước điều kiện để tách.
### Lỗi thường gặp
- Dùng microservices, Kubernetes theo phong trào khi không driver nào đòi hỏi.
- Đồng ý thêm một số 9 mà không đổi deadline hay phạm vi.
- Dùng một pattern ở mọi nơi mà không chỉ ra được driver.
::::

Team bốn người nhận làm phần mềm lịch hẹn cho mấy phòng khám ở châu Âu, hạn hai tháng. Ngay buổi đầu có người vẽ sáu microservice trên Kubernetes, "để sau này scale", và không ai hỏi một con số nào. Hết hai tháng vẫn chưa có bản cho khách dùng thử.

## Xác định architectural driver bằng con số

**Hỏi số người dùng, thời gian được ngừng và ràng buộc pháp lý trước. Các con số đó quyết định kiến trúc.**

| Driver | Con số | Kết luận |
| --- | --- | --- |
| Tải | 100 nhân viên × 200 thao tác = 20.000 request một ngày. Chia tám tiếng ra 0,7 mỗi giây, đỉnh gấp mười là 7 | Một instance, một PostgreSQL |
| Được phép ngừng | 99,5%, khoảng 3,6 giờ mỗi tháng | Một zone, backup tốt |
| Luật | Dữ liệu y tế ở EU, theo GDPR | Mã hoá, audit log, chọn region từ đầu |

Không driver nào đòi sáu service. Bản nên làm là một ứng dụng deploy một khối (modular monolith): năm module theo nghiệp vụ, một PostgreSQL managed, mỗi module một schema.

Những yêu cầu và ràng buộc quyết định kiến trúc gọi là architectural driver, gồm bốn nhóm:

- Việc hệ thống phải làm.
- Ràng buộc kinh doanh: hạn, tiền.
- Ràng buộc kỹ thuật: "phải viết bằng Java".
- Quality attribute: phải tốt tới mức nào. Nhóm này hay bị sót, vì khách nói "nhanh" rồi mọi người gật đầu. Hỏi tiếp tới khi có câu kiểu "báo cáo không quá 7 giây lúc cao điểm".

## Chi phí khi tăng availability lên 99,9% và 99,99%

**Thêm một số 9 kéo theo hạ tầng, thời gian và người trực, nên phải nói rõ chi phí trước khi nhận lời.**

| Availability | Được ngừng mỗi tháng | Phải có |
| --- | --- | --- |
| 99% | 7,2 giờ | Mức trong kế hoạch ban đầu |
| 99,9% | 43 phút | Ít nhất hai instance, database tự chuyển sang bản dự phòng, deploy không gián đoạn |
| 99,99% | 4,3 phút | Tự failover trong vài giây, người trực ngày đêm, vì không kịp xử lý bằng tay |

Driver khác cũng vậy. Kế hoạch 10 tính năng, 3 tháng mà muốn sớm một tháng thì bớt tính năng, thêm tính năng bắt buộc thì dời hạn.

Đừng từ chối ngay. Hãy nói làm được, kèm chi phí và thời gian tăng thêm, rồi để khách chọn.

## Giữ ranh giới module và ghi ADR để sau này tách được

**Bản đầu đơn giản vẫn phải có ranh giới module chặt, nếu không lúc cần tách sẽ tốn công hơn viết lại.**

1. Module gọi nhau qua interface, không ai đụng schema của ai.
2. Ghi ADR: một trang có quyết định, phương án đã bỏ và lý do.
3. Trong ADR ghi khi nào xem lại, ví dụ "hơn 300 phòng khám, hoặc có team thứ hai".
4. Chỉ tách khi số đo cho thấy module cần scale hoặc deploy riêng. "Công ty khác cũng dùng" thì chưa đủ.

AI soạn bảng driver và ADR khá nhanh, nhưng hay điền "hiệu năng cao" vào chỗ cần một con số. Gặp ô như vậy thì quay lại hỏi khách.

Muốn tập cân giữa hai phương án thì đọc [phân tích trade-off như senior](https://steelreed.com/posts/phan-tich-trade-off-nhu-senior/).

## Bài tập

### Bài 1: Khách đòi availability 99,9% giữa dự án

Làm được một tháng thì có chuỗi 80 phòng khám muốn ký, đòi 99,9%, hạn giữ nguyên. AI đề xuất "tách 5 microservice để chịu tải". Bạn đánh giá thế nào và nói gì với phía kinh doanh?

::::deep[Lời giải Bài 1]
Tính tải mới trước: khoảng 85 phòng khám × 20 nhân viên × 200 thao tác là 340.000 request một ngày, đỉnh chừng 120 mỗi giây. Một monolith vẫn gánh được, nên tải không phải lý do để tách.

Thứ thật sự đổi kiến trúc là 99,9%, tức 43 phút mỗi tháng. Cần ít nhất 2 instance không giữ trạng thái ở 2 zone, PostgreSQL có bản dự phòng tự chuyển, deploy lần lượt từng instance, migration theo kiểu thêm trước xoá sau, cảnh báo và người trực.

Với phía kinh doanh, đưa hai lựa chọn. Giữ hạn thì bản đầu còn 3 module là đặt lịch, điều trị, hoá đơn, còn kê đơn và đồng bộ hồ sơ sang đợt sau. Muốn đủ 5 module thì dời một tháng. Cả hai đều kèm phần chi phí hạ tầng tăng thêm. Chọn xong thì ghi thành ADR.
::::

### Bài 2: Tìm thành phần không driver nào đòi hỏi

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
