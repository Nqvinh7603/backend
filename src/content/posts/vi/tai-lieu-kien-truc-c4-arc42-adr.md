---
title: "Tài liệu kiến trúc phần 1: arc42, C4 model, runtime/deployment view và docs-as-code"
description: "Khi nào đáng viết tài liệu kiến trúc (quy tắc (Cx − Cy) > Cmd), 12 mục của arc42 và một template rút gọn, bốn mức của C4 model, runtime view theo use case kèm nhánh lỗi, deployment view theo môi trường, và cách giữ tài liệu sống bằng docs-as-code."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [arc42, c4-model, runtime-view, docs-as-code]
---

> Cụm bài **Tài liệu kiến trúc**: **1. arc42, C4 và docs-as-code** · [2. ADR, quality requirement và ví dụ address component](/posts/adr-va-quality-requirement)


Code cho biết hệ thống *làm gì*. Nó không cho biết hệ thống *phải đạt gì* (1.500 TPS? p99 dưới 300 ms?), *vì sao* chọn PostgreSQL chứ không phải MongoDB, phương án nào đã bị loại và vì lý do gì, hay rủi ro nào team đang chấp nhận. Sáu tháng sau, người mới (hoặc chính bạn) chỉ thấy kết quả mà không thấy lập luận, và hoặc là sợ không dám đổi, hoặc là đổi mà phá đúng cái ràng buộc đã khiến thiết kế thành như vậy.

Cụm bài này đi qua bộ công cụ phổ biến để ghi lại những thứ code không nói. Phần 1: khi nào đáng viết, arc42 (khung cho cả tài liệu), C4 (cách vẽ sơ đồ), runtime và deployment view, và docs-as-code để tài liệu không chết. [Phần 2](/posts/adr-va-quality-requirement): ADR (ghi quyết định), quality requirement (biến "nhanh", "ổn định" thành con số), sổ rủi ro, và một solution design mẫu cho address component. Phần tài liệu API cho từng endpoint đã ở bài [Async job, Idempotency-Key và tài liệu API](/posts/rest-api-async-job-va-idempotency-key).

## 1. Vì sao (và khi nào) viết tài liệu kiến trúc

Bốn mục tiêu thực tế:

- **Chia sẻ kiến thức**: người mới onboard trong vài ngày thay vì vài tuần hỏi han.
- **Làm việc nhóm**: nhiều team cùng hiểu một ranh giới service, một luồng dữ liệu.
- **Phân tích**: đặt kiến trúc cạnh yêu cầu để thấy nó có đáp ứng không, trước khi xây.
- **Giao tiếp**: với product, security, ops, đối tác; mỗi bên cần một mức chi tiết khác nhau.

Template của khoá học đưa ra một quy tắc kinh tế gọn: **viết tài liệu khi (Cx − Cy) > Cmd**, với Cx là chi phí khi không có tài liệu, Cy là chi phí khi có, Cmd là chi phí viết và duy trì tài liệu. Ví dụ: mỗi người mới mất 3 ngày hỏi về luồng thanh toán (Cx), có tài liệu thì còn 1 ngày (Cy), team nhận 6 người mỗi năm, tiết kiệm 12 ngày công; nếu viết mất 3 ngày và cập nhật 2 ngày mỗi năm (Cmd = 5) thì đáng. Một script nội bộ hai người dùng thì không.

:::tradeoff[Viết bao nhiêu tài liệu là đủ]{level=senior}
- **Quá ít** (chỉ có code và README): quyết định bị quên, cùng một cuộc tranh luận lặp lại mỗi quý, người mới phá ràng buộc mà không biết.
- **Quá nhiều** (tài liệu 80 trang mô tả từng class): không ai đọc, không ai cập nhật, và tài liệu sai còn tệ hơn không có vì người đọc tin nó.
- **Điểm cân bằng**: ghi những thứ *bền* và *không suy ra được từ code*: mục tiêu và ràng buộc, context và ranh giới, quyết định và lý do (ADR), quality requirement, rủi ro. Những thứ thay đổi theo từng commit (class, field) để code và công cụ sinh tự động lo. Áp quy tắc (Cx − Cy) > Cmd cho từng mục, không phải cho cả tài liệu.
:::
## 2. arc42: khung 12 mục

arc42 là một template mã nguồn mở cho tài liệu kiến trúc, gồm 12 mục:

| # | Mục | Trả lời câu hỏi |
| --- | --- | --- |
| 1 | Introduction and Goals | Hệ thống để làm gì, 3–5 quality goal quan trọng nhất, stakeholder là ai |
| 2 | Constraints | Ràng buộc không được tự chọn: công nghệ bắt buộc, luật, ngân sách, deadline |
| 3 | Context and Scope | Ranh giới hệ thống, ai và hệ thống nào nói chuyện với nó (nghiệp vụ và kỹ thuật) |
| 4 | Solution Strategy | Vài quyết định nền tảng định hình mọi thứ còn lại |
| 5 | Building Block View | Phân rã tĩnh: container, component (C4 mức 2, 3) |
| 6 | Runtime View | Các khối phối hợp thế nào trong từng kịch bản quan trọng |
| 7 | Deployment View | Chạy trên hạ tầng nào, môi trường nào |
| 8 | Crosscutting Concepts | Quy ước xuyên suốt: logging, bảo mật, xử lý lỗi, idempotency, i18n |
| 9 | Architecture Decisions | Các ADR |
| 10 | Quality Requirements | Cây chất lượng và các quality scenario đo được |
| 11 | Risks and Technical Debts | Rủi ro đã biết, nợ kỹ thuật, kế hoạch xử lý |
| 12 | Glossary | Thuật ngữ nghiệp vụ và kỹ thuật |

:::til[arc42 không bắt buộc điền đủ 12 mục]{level=mid}
arc42 là một danh sách mục để *khỏi quên*, không phải biểu mẫu phải điền kín. Tác giả của nó khuyến khích bỏ trống hoặc xoá mục không đem lại giá trị cho hệ thống của bạn, và làm "lean" trước rồi bổ sung dần. Giá trị lớn nhất nằm ở việc mọi tài liệu trong công ty có cùng cấu trúc: người đọc biết quyết định luôn ở mục 9, rủi ro luôn ở mục 11.
:::
## 3. Một template rút gọn dùng hằng ngày

Template của khoá học gom arc42 thành các phần dễ viết cho một solution design:

1. **General**: giới thiệu; yêu cầu (chức năng và phi chức năng); mục tiêu; ràng buộc; **context** (sơ đồ context cộng bảng các component/hệ thống liên quan: tên, vai trò, team sở hữu); **scope** (trong phạm vi và *ngoài* phạm vi, phần sau quan trọng không kém).
2. **Solution design**: mô tả giải pháp; bảng tech stack **kèm version** (Java 21, Spring Boot 3.3, PostgreSQL 16...), vì "dùng Kafka" và "dùng Kafka 2.8 có ZooKeeper" là hai câu chuyện vận hành khác nhau.
3. **System architecture**: logical view theo C4 (container, component); runtime view (một sequence diagram mỗi use case); deployment view (dev, staging, prod).
4. **ADR table**.
5. **Quality requirements table**.
6. **Risks & technical debt**.
7. **Glossary** và **change history** (ai sửa gì, khi nào, vì sao).

Ánh xạ sang arc42: General ≈ mục 1–3, Solution design ≈ mục 4, System architecture ≈ mục 5–7, phần còn lại khớp mục 9–12. Mục 8 (crosscutting) không có trong template; mình hay thêm một phần ngắn cho những quy ước như format lỗi, idempotency, logging/tracing.

Một ADR tốt không chỉ ghi phương án đã chọn. Khi quyết định đến từ việc chấm điểm nhiều phương án, ghi luôn **trọng số** của từng tiêu chí (độ trễ, chi phí, thời gian ra mắt) và **điều kiện xem lại** ("xem lại khi tải vượt X", "khi team có người vận hành Kafka"), để khi bối cảnh đổi, người sau biết quyết định cũ hợp lý vì đâu và lúc nào nên đổi. Cách chốt trọng số trước khi chấm, và công thức ideality để chấm, ở bài [Phân tích trade-off như senior](/posts/phan-tich-trade-off-nhu-senior).
## 4. C4 model: bốn mức zoom

C4 (Simon Brown) là cách vẽ sơ đồ kiến trúc theo bốn mức, mỗi mức phóng to một phần của mức trên:

| Mức | Tên | Cho thấy | Người đọc |
| --- | --- | --- | --- |
| 1 | System Context | Hệ thống của bạn là một hộp, xung quanh là người dùng và hệ thống ngoài | Mọi người, kể cả không kỹ thuật |
| 2 | Container | Các đơn vị chạy/triển khai được: app, service, DB, queue, và giao thức giữa chúng | Dev, ops, architect |
| 3 | Component | Bên trong một container: các module chính và trách nhiệm | Dev của container đó |
| 4 | Code | Class, bảng (UML, ERD) | Hiếm khi đáng vẽ tay, để IDE sinh |

:::pitfall[Đánh số C0–C4 làm lẫn các mức của C4 model]{level=mid}
Template của khoá học gọi sơ đồ context là "C0/C1" và các mức tiếp theo là C2 (container), C3 (component), C4 (code). Cách đánh số này dễ gây hiểu lầm: chữ "C4" trong tên model nghĩa là **bốn chữ C** (Context, Containers, Components, Code), không phải "mức thứ 4", và các mức được đánh số 1–4 như bảng trên. Không có "mức 0"; thứ gần nhất là *System Landscape diagram*, một sơ đồ bổ sung cho thấy nhiều hệ thống của cả công ty. Khi viết tài liệu, gọi bằng tên (Context, Container, Component) để không ai phải đoán.
:::

Ví dụ context và container cho hệ thống onboarding khách hàng có address component (mức 1 và 2 gộp trong một hình cho gọn):

```mermaid
flowchart LR
    customer["Khách hàng<br/>(mobile app, web)"]
    ops["Nhân viên vận hành<br/>(back-office)"]
    subgraph platform["Hệ thống onboarding"]
        gw["API Gateway<br/>route, auth"]
        onboarding["Onboarding Service<br/>Java 21, Spring Boot"]
        address["Address Service<br/>chuẩn hoá, xác minh địa chỉ"]
        db[("PostgreSQL<br/>address, profile")]
        bus[["Kafka<br/>address-events"]]
    end
    master["Master data địa giới<br/>(hệ thống ngoài)"]
    ocr["Dịch vụ đọc giấy tờ cư trú<br/>(hệ thống ngoài)"]
    customer -->|HTTPS/JSON| gw
    ops -->|HTTPS/JSON| gw
    gw --> onboarding
    onboarding -->|REST: tạo, lấy địa chỉ| address
    address -->|JDBC| db
    address -->|REST: tra cứu tỉnh/huyện/xã| master
    address -->|REST: trích địa chỉ từ ảnh| ocr
    address -->|publish AddressVerified| bus
```

Quy tắc giúp sơ đồ đọc được mà không cần người vẽ đứng cạnh: mỗi hộp có **tên, công nghệ, trách nhiệm**; mỗi mũi tên có **nhãn** nói làm gì và bằng giao thức nào; có chú thích (legend) cho hình dạng và màu; một sơ đồ chỉ ở **một mức** zoom.
## 5. Runtime view: một sequence diagram mỗi use case

Building block view cho thấy *có gì*; runtime view cho thấy *chúng phối hợp thế nào*. Mỗi use case quan trọng một sơ đồ, và vẽ cả nhánh lỗi, vì đó là chỗ reviewer tìm ra vấn đề.

```mermaid
sequenceDiagram
    participant App as Mobile app
    participant On as Onboarding Service
    participant Ad as Address Service
    participant MD as Master data
    participant DB as PostgreSQL
    App->>On: Gửi địa chỉ nhập tay (request_id)
    On->>Ad: POST /v1/addresses
    Ad->>DB: INSERT ... ON CONFLICT (request_id) DO NOTHING
    alt request_id đã có
        Ad-->>On: 200, địa chỉ đã lưu
    else lần đầu
        Ad->>MD: Kiểm tra tỉnh/huyện/xã có tồn tại và đúng cấp
        alt hợp lệ
            Ad->>DB: verify_status = VERIFIED, version + 1
            Ad-->>On: 201, VERIFIED
        else không hợp lệ hoặc master data timeout
            Ad->>DB: verify_status = FAILED hoặc UNVERIFIED, lưu reason, attempts + 1
            Ad-->>On: 201, cần người dùng sửa hoặc xác minh lại sau
        end
    end
```

Nhánh "master data timeout" buộc bạn trả lời câu hỏi mà happy path che mất: lưu `UNVERIFIED` và cho đi tiếp (fail-open) hay chặn onboarding (fail-closed)? Đó là một quyết định nghiệp vụ, nên nó đáng một ADR (xem [phần 2](/posts/adr-va-quality-requirement)).
## 6. Deployment view

Ghi mỗi môi trường chạy gì, bao nhiêu bản, khác nhau ở đâu:

| | Dev | Staging | Production |
| --- | --- | --- | --- |
| Address Service | 1 pod | 2 pod | 3–10 pod, HPA theo CPU, 2 zone |
| PostgreSQL | Container dùng chung | Managed, 1 instance | Managed, primary + 1 standby đồng bộ + 1 read replica |
| Kafka | 1 broker | 3 broker | 3 broker, RF 3, `min.insync.replicas=2` |
| Master data | Mock (WireMock) | Sandbox của nhà cung cấp | Production endpoint, timeout 800 ms |
| Dữ liệu | Seed giả | Bản sao đã ẩn danh | Thật |

:::pitfall[Deployment view không ghi chỗ staging khác production]{level=mid}
Hai nguồn "chạy ở staging, chết ở prod" phổ biến nhất là phụ thuộc ngoài (staging gọi mock hoặc sandbox với timeout rộng, prod gọi endpoint thật với timeout 800 ms) và dữ liệu (staging có vài nghìn dòng, prod có vài chục triệu nên plan truy vấn khác hẳn). Deployment view phải ghi rõ từng điểm khác nhau như vậy, cùng số bản chạy và cấu hình HA, để người review biết kết quả test ở staging nói được gì và không nói được gì về prod.
:::
## 7. Docs-as-code

Đối xử với tài liệu như code: viết bằng Markdown/AsciiDoc trong repo, sơ đồ bằng text (Mermaid, PlantUML, Structurizr DSL), review qua pull request, CI build ra site tĩnh và kiểm tra link chết.

:::tradeoff[Sơ đồ bằng text (diagram-as-code) hay công cụ kéo thả]{level=mid}
- **Text** (Mermaid, PlantUML, Structurizr DSL): diff được trong PR, sửa cùng commit với code, không ai giữ "file gốc" trên máy riêng. Structurizr còn sinh nhiều view C4 từ *một* model nên các sơ đồ không mâu thuẫn nhau. Nhược: bố cục tự động đôi khi xấu, khó làm sơ đồ trình bày đẹp.
- **Kéo thả** (draw.io, Excalidraw, Figma): đẹp, nhanh cho workshop và slide. Nhược: binary hoặc XML khó review, mỗi sơ đồ là một bản vẽ riêng nên dễ lệch nhau, thường không ai cập nhật.
- Dùng text cho sơ đồ sống trong tài liệu kiến trúc; dùng kéo thả cho buổi thảo luận, rồi chuyển kết quả sang text. (draw.io lưu được file `.drawio.svg` trong repo là một điểm giữa.)
:::

Một số cách giữ tài liệu không lỗi thời: đặt `docs/` cạnh code và thêm mục "cập nhật tài liệu nếu cần" vào PR template; ADR bắt buộc cho thay đổi kiến trúc trong checklist review; sinh phần cơ học (API spec, ERD) từ code; và kiểm tra quy tắc kiến trúc bằng test tự động (ArchUnit cho Java) để sơ đồ component không chỉ là mong muốn.
## Bài tập

### Bài 1: Sơ đồ container cho pet project

Đề: vẽ sơ đồ C4 mức Container cho project đặt homestay (app, API, DB, cache, cổng thanh toán).

Lời giải: các hộp `Web app (React)`, `Booking API (Spring Boot)`, `PostgreSQL + PostGIS`, `Redis (cache tìm kiếm)`, hệ thống ngoài `Cổng thanh toán`, `Email provider`; mũi tên có nhãn: "HTTPS/JSON: tìm, đặt phòng", "JDBC", "RESP: đọc/ghi cache", "HTTPS redirect + IPN", "SMTP/API: gửi xác nhận". Kiểm tra: mỗi hộp có công nghệ và trách nhiệm, không có class hay bảng (đó là mức khác).
## Câu hỏi phỏng vấn

### Junior

:::interview[arc42 là gì và dùng để làm gì?]{level=junior}
Một template mã nguồn mở cho tài liệu kiến trúc gồm 12 mục: mục tiêu, ràng buộc, context, chiến lược giải pháp, building block, runtime, deployment, khái niệm xuyên suốt, quyết định, quality requirement, rủi ro, thuật ngữ. Không bắt buộc điền đủ; giá trị chính là mọi tài liệu có cùng cấu trúc nên người đọc biết tìm gì ở đâu.
:::

:::interview[C4 model gồm những mức nào?]{level=junior}
System Context (hệ thống là một hộp cùng người dùng và hệ thống ngoài), Container (các đơn vị triển khai được như app, service, DB, queue), Component (module bên trong một container), và Code (class, bảng). Mỗi mức phóng to một phần của mức trên; mức Code hiếm khi đáng vẽ tay.
:::

### Mid

:::interview[Runtime view khác building block view thế nào?]{level=mid}
Building block view là cấu trúc tĩnh: có những container, component nào và phụ thuộc nhau ra sao. Runtime view cho thấy chúng phối hợp thế nào trong từng kịch bản, thường bằng sequence diagram, kể cả nhánh lỗi và timeout. Nhiều vấn đề (gọi đồng bộ dây chuyền, thiếu idempotency, fail-open hay fail-closed) chỉ lộ ra ở runtime view.
:::

:::interview[Một sơ đồ kiến trúc tốt cần những gì?]{level=mid}
Chỉ ở một mức zoom; mỗi hộp có tên, công nghệ và trách nhiệm; mỗi mũi tên có nhãn nói làm gì và qua giao thức nào; có legend cho hình dạng, màu; phân biệt rõ hệ thống của mình với hệ thống ngoài. Người đọc phải hiểu được mà không cần người vẽ giải thích.
:::

### Senior

:::interview[Làm sao giữ tài liệu kiến trúc không lỗi thời?]{level=senior}
Docs-as-code: tài liệu và sơ đồ dạng text trong repo, review trong cùng PR với code, CI build và kiểm tra link. Chỉ viết tay thứ bền (mục tiêu, ràng buộc, quyết định, quality requirement), sinh phần cơ học từ code (API spec, ERD). Đưa ADR và cập nhật tài liệu vào checklist review. Kiểm tra quy tắc kiến trúc bằng test (ArchUnit) để sơ đồ component được thực thi chứ không chỉ là mong muốn. Tài liệu có người sở hữu và ngày xem lại.
:::

:::interview[Khi nào không nên viết tài liệu kiến trúc?]{level=senior}
Khi chi phí viết và duy trì lớn hơn chi phí tiết kiệm được: script nội bộ ít người dùng, prototype sẽ bỏ, hay phần thay đổi theo từng commit mà code đã nói đủ. Nhưng ngay cả hệ thống nhỏ, một ADR vài dòng cho quyết định khó đảo ngược (chọn DB, ranh giới service, mô hình dữ liệu tiền) hầu như luôn đáng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| stakeholder | /ˈsteɪk.hoʊl.dər/ | bên liên quan | "We listed the stakeholders and what each of them needs from the document." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "Running on the existing PostgreSQL cluster was a hard constraint." |
| scope / out of scope | /skoʊp/ | phạm vi / ngoài phạm vi | "Geocoding is explicitly out of scope for this release." |
| building block | /ˈbɪl.dɪŋ blɑːk/ | khối xây dựng | "The building block view shows the containers and their responsibilities." |
| runtime view | /ˈrʌn.taɪm vjuː/ | góc nhìn khi chạy | "The runtime view includes the timeout path, not just the happy path." |
| deployment view | /dɪˈplɔɪ.mənt vjuː/ | góc nhìn triển khai | "The deployment view shows where staging differs from production." |
| docs-as-code | /dɑːks æz koʊd/ | tài liệu như code | "Docs-as-code means the diagrams are reviewed in the same pull request." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "The address service is the single source of truth for customer addresses." |
| legend | /ˈledʒ.ənd/ | chú thích ký hiệu của sơ đồ | "Every diagram has a legend, so nobody has to guess what a dashed line means." |
| zoom level | /zuːm ˈlev.əl/ | mức phóng to | "Keep each diagram at a single zoom level: context, container or component." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
