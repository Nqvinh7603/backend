---
title: "Phỏng vấn system design: quy trình 4 bước và cách làm rõ yêu cầu"
description: "Đề là thiết kế Airbnb, 45 phút. Mười phút đầu nên hỏi gì, đổi chữ nhanh thành con số ra sao, chia thời gian còn lại thế nào và trả lời câu vì sao chọn cái này. Kèm lời giải cho Tinder, DoorDash và Binance."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [system-design, interview, requirements, non-functional-requirements, trade-off]
---

:::summary
Dành khoảng mười phút đầu để hỏi: chốt nhiều nhất ba chức năng, xin con số cho từng yêu cầu, nói to những gì mình đang giả định. Có những thứ đó rồi thì ước lượng, vẽ sơ đồ và đào sâu một hai chỗ khó đều có chỗ bám. Chưa hỏi mà đã vẽ Kafka với Redis là lỗi hay gặp nhất.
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

Đề là "thiết kế Airbnb". Ứng viên cầm bút vẽ ngay: Kafka ở giữa, Redis bên trái, database chia shard theo `user_id`. Tới phút 30, người phỏng vấn hỏi một câu rất hiền: "hệ thống này đọc nhiều hay ghi nhiều?" Ứng viên nhìn lên bảng và không trả lời được, vì từ đầu tới giờ chưa hỏi.

Sơ đồ đó biết đâu vẫn chạy. Có điều người phỏng vấn nhìn sơ đồ để chấm những thứ khác: bạn có làm rõ đề trước khi giải không, có nói được lý do cho từng ô vuông không, nghe gợi ý rồi có biết đổi hướng không. Bỏ qua phần hỏi thì mấy điều đó không còn chỗ để thể hiện.

## Mười phút đầu chỉ để hỏi

Airbnb thật có hàng chục chức năng, còn 45 phút chỉ đủ làm kỹ ba cái. Mình lọc bằng hai câu: chức năng nào gỡ đúng chỗ khách đang khổ, và chức năng nào ra tiền. Ở đây là tìm chỗ ở theo vị trí và đặt phòng. Chat với đánh giá thì nói to là để ngoài phạm vi, còn giờ sẽ quay lại, rồi hỏi người phỏng vấn thấy vậy có được không. Họ lắc đầu lúc này thì bạn mất một phút, để tới phút 30 mới biết thì mất cả buổi.

Viết mỗi chức năng thành một câu có đủ ai, làm gì, với cái gì: "khách đặt một phòng từ đêm A tới đêm B". Câu như vậy chứa sẵn các bảng dữ liệu (khách, phòng, đêm) và gần như cả endpoint, lát nữa đỡ phải nghĩ lại từ đầu.

Điều gì bạn tự đoán thì nói rõ là đang đoán và ghi lên góc bảng, ví dụ "em giả định đọc gấp 100 lần ghi". Sai thì họ sửa ngay. Có hai câu hay bị quên mà ảnh hưởng nhiều: truy vấn nào chạy nhiều nhất, và hai người cùng đặt một phòng thì sao.

## Đổi chữ "nhanh" thành con số

Không ai thiết kế được theo câu "hệ thống phải nhanh và ổn định". Với Airbnb, sau vài câu hỏi bạn có thể viết được chừng này:

```text
50 triệu người dùng, 5 triệu DAU, 10 lượt tìm/người/ngày
  → 50 triệu lượt tìm/ngày ≈ 600 QPS trung bình, cao điểm ×5 ≈ 3K QPS
Đặt phòng 200K/ngày ≈ 2–3 TPS, nhưng KHÔNG được bán trùng một đêm
Tìm kiếm: p99 < 300 ms; giá trễ vài giây chấp nhận được (eventual consistency)
Availability: tìm 99,95%, đặt 99,9% (thà trả lỗi còn hơn đặt sai)
Lưu lịch sử đặt 7 năm (kế toán); ảnh ở object storage
```

Đọc lại sẽ thấy trong một hệ thống có hai bộ yêu cầu khác hẳn nhau. Tìm kiếm thì nhiều, được phép cũ vài giây, nên cache và bản sao chỉ đọc đều dùng được. Đặt phòng chỉ hai ba lượt mỗi giây nhưng không được sai lượt nào, nên một database thường với transaction là hợp, và thà báo lỗi còn hơn bán một đêm cho hai người. Nhìn vào mấy con số này, Kafka ở giữa sơ đồ lúc nãy chưa có lý do gì để đứng đó.

Ở đoạn này nhiều người dùng lẫn availability và reliability. Availability hỏi hệ thống có trả lời không, reliability hỏi nó trả lời có đúng không. Một API lúc nào cũng trả 200 nhưng thỉnh thoảng trừ tiền hai lần thì availability rất đẹp, còn reliability thì hỏng. Làm ví tiền phải lo chuyện đúng trước. Làm mạng xã hội thì ưu tiên lúc nào cũng mở được.

## Chia nốt thời gian còn lại

```mermaid
flowchart LR
  A["1. Hiểu vấn đề, chốt phạm vi"] --> B["2. Ước lượng"]
  B --> C["3. High-level: API, data model, sơ đồ"]
  C --> D["4. Deep dive"]
  D -.->|"phát hiện mới"| C
```

Ước lượng chỉ nên mất 3 tới 5 phút, cần đúng bậc độ lớn là đủ ([cách tính nhanh ở đây](https://steelreed.com/posts/uoc-luong-back-of-the-envelope/)). Tiếp theo là 10 tới 15 phút cho API, bảng dữ liệu và sơ đồ khối, đi trọn một vòng từ lúc khách bấm tìm tới lúc đặt xong.

Phần dài nhất, 15 tới 20 phút, để đào một hai chỗ khó. Hỏi xem họ muốn đào chỗ nào. Nếu họ để bạn chọn thì lấy chỗ dễ hỏng nhất, ở đề này là hai người bấm đặt cùng một đêm. Đào xuống mà thấy sơ đồ sai thì cứ sửa trước mặt họ, mũi tên quay ngược trong hình là vì vậy. Nhớ chừa hai phút cuối để nói tải tăng mười lần thì chỗ nào gãy trước.

## Khi bị hỏi vì sao chọn cái này

"Netflix cũng dùng Cassandra" là câu trả lời yếu, vì bạn không có tải của Netflix. Hãy trả lời bằng cách món đó chạy bên trong. Chẳng hạn cần tìm phòng giá từ 34 tới 88 đô: index B-Tree giữ các giá trị theo thứ tự, nên database nhảy tới 34 rồi đọc liền một mạch tới 88. Nói được vậy là đủ lý do chọn B-Tree. Muốn dùng Cassandra thì lý do là ghi nhiều, đọc theo khoá, chấp nhận dữ liệu trễ một chút.

Món nào bạn chưa giải thích được như thế thì đừng đưa lên bảng, vì người phỏng vấn thường hỏi trúng món đó. Lúc tập ở nhà, bạn có thể nhờ AI ra đề rồi vặn "vì sao" sau mỗi lựa chọn, còn mình bấm giờ đủ 45 phút.

## Bài tập

### Bài 1: Chọn chức năng cho ứng dụng hẹn hò

Liệt kê các chức năng của một ứng dụng kiểu Tinder, rồi chọn ba cái đáng làm trong 45 phút. Chỗ nào đáng đào sâu?

::::deep[Lời giải Bài 1]
Danh sách đầy đủ gồm hồ sơ (ảnh, tuổi, sở thích), feed hồ sơ theo vị trí và bộ lọc, vuốt thích hoặc bỏ qua, hai bên cùng thích thì match, nhắn tin sau khi match, gói trả phí.

Ba cái nên chọn là feed theo vị trí (người dùng vào app để tìm người gần mình), vuốt và match (lõi của sản phẩm), gói trả phí (ra tiền). Chat để ngoài phạm vi vì riêng nó đã là một đề khác.

Đào sâu ở feed: cần index không gian (geohash, quadtree hoặc PostGIS) và phải loại những hồ sơ đã vuốt, mỗi người một tập rất lớn, có thể dùng Bloom filter. Match cũng đáng đào vì phải bắt được trường hợp hai lượt thích tới gần như cùng lúc.
::::

### Bài 2: Giao đồ ăn và sàn giao dịch

Đặt yêu cầu có số cho (a) giao đồ ăn kiểu DoorDash và (b) sàn giao dịch kiểu Binance. Vì sao thứ tự ưu tiên khác nhau?

::::deep[Lời giải Bài 2]
(a) Tải dồn vào giờ ăn, gấp 5 tới 10 lần lúc vắng. Với 10 triệu đơn mỗi ngày, đỉnh khoảng 1.000 đơn/giây. Phần nặng nhất là vị trí tài xế: 500.000 người online, 4 giây gửi một lần, thành 125.000 lần ghi mỗi giây. Đặt đơn cần 99,95%, tìm nhà hàng p99 dưới 300 ms, một đơn không được giao cho hai tài xế.

(b) Khớp lệnh phải đúng tuyệt đối, không mất, không trùng, thường làm bằng một luồng khớp tuần tự cho mỗi cặp và ghi log mọi sự kiện. Bảo mật đứng đầu. Cập nhật order book p99 dưới 100 ms, availability 99,99%, nhưng khi nghi dữ liệu sai thì dừng khớp.

Giao đồ ăn gán nhầm thì gán lại tài xế khác được. Sàn giao dịch khớp sai rồi thì rất khó sửa, nên chuyện đúng đứng trên chuyện luôn mở cửa.
::::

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
