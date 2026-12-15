---
title: "Kiến trúc phần mềm thực dụng: architectural driver, vai trò kiến trúc sư và quyết định theo bối cảnh"
description: "Bốn nhóm architectural driver (functional requirement, business constraint, technical constraint, quality attribute), vì sao chúng kéo nhau, cách giữ thực dụng mà không đóng cửa tương lai, vai trò kiến trúc sư hiện đại, và một case SaaS phòng khám áp dụng từ đầu đến cuối."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [software-architecture, architectural-drivers, quality-attributes, pragmatism, architect-role]
---

:::summary
```mermaid
flowchart LR
  D["Driver có con số"] --> K["Kiến trúc"]
  F["Functional"] --> D
  B["Business constraint"] --> D
  T["Technical constraint"] --> D
  Q["Quality attribute"] --> D
```

- Kiến trúc chọn theo bốn nhóm **architectural driver**, và con số của chúng.
- Bốn nhóm **kéo nhau**: đổi một driver thì ít nhất một driver khác phải đổi theo.
- Mỗi "số 9" availability giảm downtime cho phép 10 lần và đòi thêm hạ tầng.
- Thực dụng = giải bài toán đang có bằng số liệu thật, **giữ cửa mở** bằng ranh giới module.
- Bẫy số 1: microservices, Kubernetes khi không driver nào đòi.

**Đọc tiếp nếu:** bạn phải bảo vệ "đơn giản trước" trước người muốn microservices.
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

## 1. Vấn đề

Team 4 người, deadline 2 tháng, tải dưới 10 request/giây. Có người muốn 6 microservice trên Kubernetes "để sau này scale". Hết 2 tháng vẫn chưa có MVP.

## 2. Ý chính

**Architectural driver** là thứ buộc kiến trúc có hình dạng này chứ không phải hình dạng khác. Có bốn nhóm:

| Nhóm | Là gì | Ví dụ |
| --- | --- | --- |
| **Functional requirement** | Hệ thống phải làm gì | "Đặt lịch khám" |
| **Business constraint** | Thời gian, người, tiền, luật | "Xong trong 2 tuần", "3 dev", GDPR |
| **Technical constraint** | Công nghệ bắt buộc | "Chạy trên nền tảng nội bộ", "viết bằng Java" |
| **Quality attribute** | Tốt đến mức nào | "Availability ≥ 99,5%", "báo cáo ≤ 7 giây giờ cao điểm" |

**Quality attribute** quyết định hình dạng: cùng 10 tính năng có thể chạy trên một server hoặc cần ba region, tuỳ con số. Hãy **hỏi con số** từ đầu.

### 2.1 Vì sao không được cả?

Driver kéo nhau. Kế hoạch: 10 tính năng, 3 tháng, availability 99%.

| Thay đổi | Hệ quả bắt buộc |
| --- | --- |
| Ra MVP sớm 1 tháng | Cắt tính năng |
| 99% → 99,9% | Thêm hạ tầng; hoặc dời deadline, hoặc cắt tính năng |
| Thêm 1 tính năng bắt buộc | Dời deadline |

::::deep[Tính downtime cho phép]
Downtime cho phép = (1 − availability) × thời gian.

| Availability | Downtime/tháng | Thường cần |
| --- | --- | --- |
| 99% | ≈ 7,2 giờ | Một instance |
| 99,9% | ≈ 43 phút | ≥ 2 instance, DB failover, deploy không downtime |
| 99,99% | ≈ 4,3 phút | Failover vài giây, trực 24/7 |
::::

### 2.2 Thực dụng nghĩa là gì?

Giải vấn đề đang có (hoặc vài tuần tới) theo **số liệu quan sát**, không theo "năm sau có thể cần". Nhưng **giữ lựa chọn mở**: ranh giới module rõ, mỗi module sở hữu dữ liệu riêng.

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Một deployment unit, module chặt | Team nhỏ, tải vừa phải, deadline gần | Nhiều team cần deploy riêng |
| Tách service | Có số liệu cho thấy một module cần scale hoặc deploy riêng | "Công ty khác cũng dùng" |

**Kiến trúc sư** là một chức năng trong team: hiểu nghiệp vụ, nói rõ cái giá trước khi cam kết, dám nói "dừng".

## 3. Áp dụng: SaaS cho phòng khám

Thay bảng tính cho 3–5 phòng khám ở châu Âu.

| Driver | Giá trị | Đọc ra |
| --- | --- | --- |
| Deadline | 2 tháng | Không dựng nền tảng phân tán |
| Luật | Dữ liệu y tế ở EU (GDPR) | Mã hoá, audit log, region EU |
| Availability | 99,5% (≈ 3,6 giờ/tháng) | Một zone, backup tốt |
| Quy mô | 100 nhân viên × 200 thao tác/ngày | ≈ 0,7 request/giây, đỉnh ~7 |

Kết luận: **một deployment unit**, 5 module theo nghiệp vụ, một PostgreSQL managed, **schema riêng mỗi module**. Ghi **ngưỡng kích hoạt**: "hơn 300 phòng khám hoặc có team thứ hai thì xem lại".

## 4. Làm việc với AI

**Giao cho AI:** soạn bảng driver, ADR, tính tải và downtime.

**Tự kiểm:**

- [ ] Mỗi quality attribute có con số, không phải "nhanh", "ổn định".
- [ ] Mỗi thành phần (cache, broker, service riêng) chỉ ra được driver đòi nó.
- [ ] ADR có phương án đã bỏ và lý do bỏ.
- [ ] Có giới hạn giả định và ngưỡng xem lại.

## 5. Bài tập

### Bài 1: Driver đổi giữa chừng

Sau 1 tháng, một chuỗi 80 phòng khám muốn ký, đòi 99,9%; deadline giữ nguyên. AI đề xuất "tách 5 microservice để chịu tải". Đánh giá và đề xuất với business.

::::deep[Lời giải Bài 1]
- **Tải mới:** ~85 phòng khám × 20 nhân viên × 200 thao tác ≈ 340.000 request/ngày, đỉnh ~120 RPS. Vẫn vừa một monolith; tải **không** phải lý do tách.
- **99,9%** (43 phút/tháng) mới là thứ đổi kiến trúc: ≥ 2 instance stateless ở 2 zone, PostgreSQL có standby failover tự động, deploy rolling, migration expand/contract, cảnh báo và người trực.
- **Với business:** giữ deadline thì MVP còn 3 module (đặt lịch, điều trị, hoá đơn), dời kê đơn và đồng bộ hồ sơ sang đợt 2; hoặc đủ 5 module và dời 1 tháng. Kèm chi phí hạ tầng tăng thêm. Ghi thành ADR.
::::

### Bài 2: Tìm thành phần thừa

Với dự án bạn đang làm: viết bảng driver có con số, rồi chỉ ra một thành phần không driver nào đòi.

::::deep[Gợi ý lời giải Bài 2]
Thành phần thừa hay gặp: Redis cache khi bảng 20.000 dòng và p95 đã 40 ms; Kafka chỉ để gửi email khi bảng outbox và job định kỳ là đủ; Kubernetes cho một service một instance. Câu hỏi kiểm: "gỡ nó ra thì driver nào bị vi phạm?" Không chỉ ra được thì gỡ.
::::

## Tóm tắt

- Bốn nhóm driver: functional, business constraint, technical constraint, quality attribute.
- Quality attribute có con số mới quyết định hình dạng kiến trúc.
- Mỗi số 9 thêm vào: downtime cho phép giảm 10 lần, hạ tầng tăng.
- Đổi một driver thì phải đổi driver khác.
- Đơn giản trước, ranh giới module chặt, ghi ngưỡng để tách.

Đọc thêm: [Phân tích trade-off như senior](/posts/phan-tich-trade-off-nhu-senior).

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

Tham khảo: sách *Master Software Architecture: A Pragmatic Guide* của Maciej "MJ" Jedrzejewski (2024); phần ước lượng, bảng availability, bài tập và lời giải là của mình.
