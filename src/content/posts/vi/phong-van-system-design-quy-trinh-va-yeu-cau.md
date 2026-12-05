---
title: "Phỏng vấn system design: quy trình 4 bước và cách làm rõ yêu cầu"
description: "System design là gì, khác kiến trúc ở đâu, người phỏng vấn chấm gì, bốn bước trong 45 phút, cách chọn tối đa ba functional requirement, biến non-functional requirement thành con số, và cách chứng minh một thiết kế tốt khi chưa code. Kèm lời giải cho Tinder, DoorDash và Binance."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [system-design, interview, requirements, non-functional-requirements, trade-off]
---

:::summary
```mermaid
flowchart LR
  A["1. Hiểu vấn đề, chốt phạm vi"] --> B["2. Ước lượng"]
  B --> C["3. High-level: API, data model, sơ đồ"]
  C --> D["4. Deep dive"]
  D -.->|"phát hiện mới"| C
```

- System design = giải quyết vấn đề + kiến thức nền; phỏng vấn làm từ đầu, thực tế bị giới hạn thời gian, tiền, người.
- Bốn bước: chốt phạm vi → ước lượng → high-level design (API, data model, sơ đồ) → deep dive.
- Functional requirement: chọn **tối đa 3**, ưu tiên cái giải nỗi đau của khách và cái ra tiền.
- Non-functional requirement phải có **con số**: DAU, QPS, p99, % availability, dung lượng, retention.
- Bẫy số 1: nhảy vào giải pháp (Kafka, Redis, sharding) trước khi biết mình giải bài gì.

**Đọc tiếp nếu:** bạn sắp vào vòng system design 45 phút.
:::

::::sheet
### Người phỏng vấn chấm gì
System design = giải quyết vấn đề + kiến thức nền. Thiết kế cuối cùng chỉ là **bằng chứng** cho bốn thứ được chấm.

- Giải quyết vấn đề: làm rõ đề, phân tích phương án.
- Nền tảng: trả lời "vì sao" bằng cấu trúc dữ liệu, I/O, mạng.
- Giao tiếp: dẫn dắt, nói to giả định, nhận gợi ý.
- Điểm cộng: tư duy sản phẩm, biết tính năng nào ra tiền.

### Bốn bước trong 45 phút
Đi theo **bốn bước cố định** để không lạc. Không có thiết kế "cuối cùng": deep dive có thể bắt sửa high-level design.

```mermaid
flowchart TD
  A["Hiểu vấn đề, chốt phạm vi: 5–8 phút"] --> B["Ước lượng QPS, dung lượng: 3–5 phút"]
  B --> C["High-level: API, data model, sơ đồ: 10–15 phút"]
  C --> D["Deep dive 1–2 điểm khó: 15–20 phút"]
  D -.->|"phát hiện mới"| C
  D --> E["Chốt: bottleneck, hướng mở rộng"]
```

### Functional requirement: tối đa ba
Hệ thống thật có hàng chục FR, nhưng 45 phút chỉ giải **tối đa ba**. Mỗi FR là một câu đủ **actor, activity, work object**.

| Câu hỏi lọc | Airbnb |
| --- | --- |
| Giải trực tiếp nỗi đau của khách? | Tìm homestay theo vị trí |
| Trực tiếp ra tiền? | Đặt phòng |
| Còn lại | Nói rõ ngoài phạm vi, làm sau nếu còn giờ |

### NFR phải có con số
"Nhanh", "ổn định" chưa phải yêu cầu; "p99 < 200 ms ở 10K QPS" mới là yêu cầu. NFR quan trọng là thứ **làm hỏng trải nghiệm** hoặc **chặn tăng trưởng**.

| NFR | Câu hỏi ra số |
| --- | --- |
| Performance | p99 bao nhiêu ms, bao nhiêu QPS? |
| Availability | 99,9% = ~8,8 giờ chết/năm? |
| Reliability | Lỗi có mất tiền, mất bao nhiêu dữ liệu? |
| Scalability | Tải tăng bao nhiêu mỗi năm, có flash sale? |

### Đánh giá thiết kế khi chưa code
**Điều kiện cần**: đáp ứng FR, NFR, ràng buộc. **Điều kiện đủ**: bằng chứng cơ chế, tìm bằng cách hỏi "vì sao" tới tận đáy.

```text
Yêu cầu: tìm các giá trị X từ 34 tới 88
B+Tree: lá có thứ tự
  tìm đầu khoảng   O(log N)
  quét M phần tử   O(M)
  tổng             O(log N + M)
=> chọn index B-Tree có lý do
```

### Ghi nhớ
- Nói to giả định, ghi lên bảng để được sửa.
- Availability: có trả lời; reliability: trả lời đúng.
- Thứ tự NFR đổi theo loại hệ thống và vòng đời.
- Hỏi xác nhận phạm vi với người phỏng vấn.
### Điểm phỏng vấn
- Mười phút đầu làm gì? → Chốt tối đa ba FR, xin số NFR, nói giả định.
- API luôn 200 nhưng trừ tiền hai lần? → Thiếu reliability, không phải availability.
- Ví điện tử ưu tiên NFR nào? → Reliability, security trước; mạng xã hội ưu tiên availability.
### Lỗi thường gặp
- Câu đầu tiên "mình dùng Kafka và Redis" khi chưa hiểu bài.
- Biện minh bằng "Netflix cũng dùng Cassandra" thay vì nói cơ chế.
- Để NFR ở dạng tính từ "nhanh, ổn định", không có con số.
::::

::::lab
**Nhiệm vụ:** Viết requirement cho nạp tiền của MiniWallet (Phase 5, `wallet-service`, `POST /topups`), biến bốn cái thành test Given/When/Then chạy được.

**Tự viết:** bảng FR/NFR có số, `api/TopUpController`, `TopUpAcceptanceTest` · **Được nhờ agent:** tài khoản `BANK_SETTLEMENT`, khung `IntegrationTest`, hàm percentile.

1. Viết `docs/topup-requirements.md`: ba FR (cộng đúng số tiền, retry cùng key cộng một lần, giới hạn 1.000–50.000.000) và NFR có số.
2. Viết `POST /topups` gọi `IdempotentTransferHandler`, chuyển từ `BANK_SETTLEMENT` sang ví; ngoài giới hạn trả `400`.
3. Viết `TopUpAcceptanceTest`: mỗi FR một test, `@DisplayName` là câu Given/When/Then.
4. Thêm NFR-1: 20 luồng gửi 400 lần nạp, assert p95 < 300 ms và 0 lỗi.
5. Chạy `mvn -pl wallet-service test -Dtest=TopUpAcceptanceTest`, mỗi requirement in một dòng.

### Kết quả phải thấy
```text
FR-1 -> 201 balance=500000.00
FR-2 -> retry 201 balance=500000.00 transfers=1
FR-3 -> amount 0: 400, amount 60000000: 400, balance=0.00
NFR-1 -> 400 top-ups, 20 clients: p50=56 ms p95=90 ms errors=0 (limit p95 < 300 ms)
Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Viết test cho "nạp tiền phải nhanh": không có gì để assert, cùng 90 ms người bảo nhanh, người bảo chậm. Có số thì đổi số là đổi kết luận: `-Dp95.limit.ms=50` làm test đỏ với `p95 95 ms >= 50 ms`.

### Agent hỏi lại bạn
- p95 < 300 ms đo ở đâu, bao nhiêu client? Sao không dùng trung bình?
- 400 lần nạp cùng trừ `BANK_SETTLEMENT`: tải tăng thì nghẽn ở đâu?
- NFR nào không test được bằng JUnit? Kiểm bằng gì?
::::

## 1. Vấn đề

Đề: "thiết kế Airbnb". Ứng viên vẽ ngay Kafka, Redis, sharding theo `user_id`. Phút 30, người phỏng vấn hỏi "hệ thống này đọc nhiều hay ghi nhiều?" và ứng viên không biết.

## 2. Ý chính

Như khám bệnh: hỏi triệu chứng trước, kê đơn sau. Người phỏng vấn chấm **giải quyết vấn đề**, **nền tảng** (trả lời "vì sao" bằng cấu trúc dữ liệu, I/O, mạng), **giao tiếp**, và điểm cộng **tư duy sản phẩm**; thiết kế cuối chỉ là bằng chứng.

| Bước | Làm gì | Thời gian |
| --- | --- | --- |
| 1. Hiểu vấn đề | FR (tối đa 3), NFR có số, giả định, ngoài phạm vi | 5–8 phút |
| 2. Ước lượng | QPS đọc/ghi, dung lượng, băng thông | 3–5 phút |
| 3. High-level design | API, data model, sơ đồ khối | 10–15 phút |
| 4. Deep dive | 1–2 điểm khó: lưu trữ, concurrency, hot key, failure | 15–20 phút |
| Chốt | bottleneck còn lại, hướng mở rộng | 2–3 phút |

Tách **giả định** khỏi **sự thật** và nói to ra.

### 2.1 Functional requirement: chọn tối đa ba

45 phút chỉ giải được ba FR. Hai câu hỏi lọc: chức năng nào **giải trực tiếp vấn đề của khách** (Airbnb: tìm homestay theo vị trí), chức năng nào **ra tiền** (đặt phòng). Viết đủ **actor, activity, work object**: "Bệnh nhân đặt lịch hẹn với bác sĩ": câu đủ ba phần lộ ra thực thể cho data model và endpoint cho API.

### 2.2 Non-functional requirement: tính từ thành con số

"Nhanh", "ổn định" chưa phải yêu cầu; "p99 < 200 ms ở 10K QPS" mới là yêu cầu. NFR then chốt là thứ **làm hỏng trải nghiệm** hoặc **chặn tăng trưởng**.

| Hệ thống | NFR đứng đầu | Không ưu tiên khi |
| --- | --- | --- |
| Tiền, sàn giao dịch | reliability, security | availability khi nghi dữ liệu sai: dừng còn hơn sai |
| Feed mạng xã hội | availability, latency | consistency tức thì |
| Startup giai đoạn đầu | tốc độ ra tính năng, chi phí | scalability xa |

**Availability** hỏi "có đang trả lời không"; **reliability** hỏi "có làm đúng không".

## 3. Áp dụng: NFR cho hệ thống đặt homestay

```text
50 triệu người dùng, 5 triệu DAU, 10 lượt tìm/người/ngày
  → 50 triệu lượt tìm/ngày ≈ 600 QPS trung bình, cao điểm ×5 ≈ 3K QPS
Đặt phòng 200K/ngày ≈ 2–3 TPS, nhưng KHÔNG được bán trùng một đêm
Tìm kiếm: p99 < 300 ms; giá trễ vài giây chấp nhận được (eventual consistency)
Availability: tìm 99,95%, đặt 99,9% (thà trả lỗi còn hơn đặt sai)
Lưu lịch sử đặt 7 năm (kế toán); ảnh ở object storage
```

Một hệ thống có **hai bộ NFR**: luồng đọc nhanh và chấp nhận cũ, luồng ghi chậm hơn nhưng đúng.

::::deep[Đánh giá thiết kế khi chưa code]
- **Điều kiện cần**: đáp ứng FR, NFR và ràng buộc (timeline, chi phí, năng lực đội).
- **Điều kiện đủ**: bằng chứng cơ chế cho mỗi lựa chọn, tìm bằng cách hỏi "vì sao" tới tận đáy. "Tìm giá trị X từ 34 tới 88": B+Tree giữ lá có thứ tự, tìm đầu khoảng O(log N) rồi quét M phần tử, nên chọn index B-Tree là có lý do.
- **Không phải bằng chứng**: "Netflix dùng Cassandra nên mình dùng". Bằng chứng là: "ghi nhiều, truy cập theo khoá, chấp nhận eventual consistency, nên LSM tree ghi tuần tự hợp hơn B-Tree".
- **Khả năng scale**: tải tăng 10 lần thì chỗ nào gãy trước.
- **Câu hỏi làm rõ FR hay quên**: câu truy vấn nào chạy nhiều nhất (quyết định index, cache, cách chia dữ liệu); in-house hay SaaS (cách ly tenant); cần realtime không; hai người đặt cùng phòng thì sao; thông báo có được mất, được trùng không.
::::

## 4. Làm việc với AI

**Giao cho AI:** đóng vai người phỏng vấn hỏi vặn, kiểm phép ước lượng, liệt kê câu hỏi làm rõ cho một đề.

**Tự kiểm bản thiết kế (của mình hay AI soạn):**

- [ ] Có tối đa ba FR, mỗi cái đủ actor, activity, object.
- [ ] Mỗi NFR có con số; luồng đọc và ghi có NFR riêng.
- [ ] Mỗi thành phần (cache, broker, shard) có lý do từ FR/NFR, không phải "hãng X dùng".
- [ ] Có ít nhất một deep dive vào điểm khó nhất (concurrency, hot key, failure).

## 5. Bài tập

### Bài 1: FR của ứng dụng hẹn hò

Liệt kê FR của một ứng dụng hẹn hò kiểu Tinder, rồi chọn ba cái đáng giải trong 45 phút. Điểm nào đáng deep dive?

::::deep[Lời giải Bài 1]
- FR đầy đủ: hồ sơ (ảnh, tuổi, sở thích); feed hồ sơ theo vị trí và bộ lọc; vuốt thích hoặc bỏ qua, cùng thích thì match; nhắn tin sau khi match; gói trả phí.
- Chọn ba: **feed theo vị trí** (giải vấn đề "tìm người gần mình"), **vuốt và match** (lõi sản phẩm), **gói trả phí** (ra tiền). Chat để ngoài phạm vi: nó là cả một bài thiết kế riêng.
- Deep dive: feed cần index không gian (geohash, quadtree, PostGIS) và loại hồ sơ đã vuốt (set lớn mỗi người, có thể Bloom filter); match phải phát hiện được khi hai lượt thích tới gần như cùng lúc.
::::

### Bài 2: NFR của sàn giao dịch so với giao đồ ăn

Tìm NFR có số cho (a) giao đồ ăn kiểu DoorDash và (b) sàn giao dịch kiểu Binance. Vì sao thứ tự khác nhau?

::::deep[Lời giải Bài 2]
- **(a) Giao đồ ăn**: tải dồn giờ ăn, gấp 5–10 lần thấp điểm; 10 triệu đơn/ngày, đỉnh ~1.000 đơn/giây. Vị trí tài xế 4 giây một lần với 500K tài xế online là ~125K ghi/giây: phần nặng nhất. Đặt đơn 99,95%; tìm nhà hàng p99 < 300 ms; một đơn không giao cho hai tài xế.
- **(b) Sàn giao dịch**: khớp lệnh đúng tuyệt đối, không mất, không trùng (một luồng khớp tuần tự mỗi cặp, ghi log sự kiện); security hàng đầu; cập nhật order book p99 < 100 ms; availability 99,99%, nhưng nghi dữ liệu sai thì **dừng khớp**.
- Khác nhau: ở (b) đúng đắn đứng trên sẵn sàng. Giao đồ ăn chấp nhận gán lại tài xế; sàn không chấp nhận khớp sai rồi sửa sau.
::::

## Tóm tắt

- Bốn bước: phạm vi, ước lượng, high-level design, deep dive.
- Tối đa ba FR: cái giải nỗi đau của khách và cái ra tiền.
- NFR phải có số; luồng đọc và ghi thường có NFR khác nhau.
- Availability khác reliability; thứ tự NFR theo loại hệ thống.
- Hiểu vấn đề trước khi chọn công nghệ; bằng chứng là cơ chế, không phải tên hãng.

Đọc thêm: [Nguyên tắc scalability, performance, availability](/posts/nguyen-tac-scalability-performance-availability).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| requirement | /rɪˈkwaɪr.mənt/ | yêu cầu | "Let me clarify the requirements before I draw anything." |
| functional requirement | /ˈfʌŋk.ʃən.əl/ | yêu cầu chức năng | "I'll limit the scope to three functional requirements." |
| non-functional requirement | /nɑːn ˈfʌŋk.ʃən.əl/ | yêu cầu phi chức năng | "The key non-functional requirement here is low read latency." |
| out of scope | /aʊt əv skoʊp/ | ngoài phạm vi | "Chat is out of scope for this session." |
| assumption | /əˈsʌmp.ʃən/ | giả định | "My assumption is a read-to-write ratio of about 100 to 1." |
| stakeholder | /ˈsteɪkˌhoʊl.dɚ/ | người liên quan | "Who are the stakeholders: riders, drivers or restaurants?" |
| access pattern | /ˈæk.ses ˈpæt̬.ɚn/ | cách dữ liệu được truy cập | "The access pattern is mostly lookups by user ID." |
| deep dive | /diːp daɪv/ | đi sâu | "Which component would you like me to deep dive into?" |
| bottleneck | /ˈbɑː.t̬əl.nek/ | nút thắt cổ chai | "The bottleneck will be writes to the location table." |
| reliability | /rɪˌlaɪ.əˈbɪl.ə.t̬i/ | độ tin cậy, làm đúng | "For payments, reliability matters more than availability." |
