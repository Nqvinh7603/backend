# Bộ câu hỏi phỏng vấn

## Chủ đề con (bộ câu), 29/11/2026

Mỗi chủ đề chia thành 2–9 bộ câu theo thứ tự một buổi phỏng vấn thật đi qua: nền tảng → bên trong → sự cố production → bài thiết kế.
`_index.md` liệt kê `subtopics:` (id, title, description; vi và en cùng id), mỗi câu ghi `subtopic: <id>` ngay sau `order:`.
`order` = (vị trí bộ × 100) + (vị trí câu trong bộ × 10). Nguồn của cả hai là `scripts/interview-subtopics.mjs`:
thêm câu mới thì thêm slug vào đúng bộ trong file đó rồi chạy `node scripts/interview-subtopics.mjs`.
Thứ tự đi từ từ (30/11/2026): các bộ nền tảng trước, khó dần về sau; trong một bộ luôn Junior → Middle → Senior.
Câu trùng ý (30/11/2026): giải thích đầy đủ ở một câu, câu kia giữ một câu tóm + link trong thân `[tên câu](/interview/<chủ đề>/<slug>/)` (bản en `/en/interview/…`) và thêm slug vào `related:`.
Test `content.test.ts` báo câu thiếu bộ, bộ rỗng, vi/en lệch nhau, cấp độ lùi trong một bộ, hoặc link trong thân trỏ sai câu / sai chủ đề / thiếu `/en`.

## Cờ truy cập `access`

Mỗi câu (`<vi|en>/<chủ đề>/<slug>.md`) ghi trong frontmatter, ngay sau `level:`:

```yaml
access: free   # hoặc: pro
```

Hai bản vi và en của cùng một câu luôn cùng giá trị. Thiếu hoặc gõ sai thì câu được coi là `pro` (đóng cửa khi nghi ngờ).
Cấp độ (`level`) không quyết định truy cập: câu junior vẫn có thể là `pro` và ngược lại.

| Giá trị | Ai đọc được đáp án | Áp dụng thêm |
| --- | --- | --- |
| `free` | mọi tài khoản đã đăng nhập (khách vẫn bị mời đăng nhập như cả mục Phỏng vấn) | không |
| `pro` | chỉ tài khoản Pro và quản trị có quyền; người khác chỉ thấy tên câu, chủ đề và bảng mời Pro | hạn mức số câu pro khác nhau mỗi ngày, watermark, chặn chép, nhật ký xem |

Chủ site đổi được từng câu ở trang quản trị, tab **Nội dung** (cột "Truy cập": Mặc định theo frontmatter / Miễn phí / Pro).
Ghi đè có hiệu lực trong vài giây, không cần build lại (cùng cơ chế với trạng thái ẩn / chỉ thành viên).

## Tiêu chí phân loại

`free`: kiến thức phổ biến, trang đầu Google đã có câu trả lời tốt tương đương.

- Câu hỏi chuẩn sách giáo khoa / blog phỏng vấn: định nghĩa, "X là gì", "X khác Y thế nào", "X hoạt động ra sao" ở mức mọi tutorial đều nói.
- Đáp án chủ yếu là nội dung chuẩn đó; vài dòng mẹo ngắn không làm câu thành `pro`.
- Ví dụ: JDK vs JRE vs JVM, `==` vs `equals`, HashMap hoạt động thế nào, ACID là gì, REST là gì, INNER vs LEFT JOIN, HTTP status code.

`pro`: "bí kíp" của chủ site, không dễ tìm thấy bằng một lần tìm kiếm.

- Câu theo tình huống / sự cố ("production bị…", "khi X xảy ra bạn làm gì"), kinh nghiệm dự án thật.
- Số liệu đo được, playbook gỡ lỗi / tinh chỉnh, phân tích đánh đổi có khuyến nghị.
- Câu hỏi nối tiếp khó, chỗ đa số bài viết nói sai mà đó là giá trị chính của đáp án.
- Đáp án thiết kế hệ thống theo bài toán ("thiết kế X"), câu behavioral / kể chuyện.
- Câu có tiêu đề chuẩn nhưng phần lớn đáp án là playbook hay đánh đổi từ kinh nghiệm: `pro`.

`pro_only`: phần khó và hiếm nhất (Senior, nội tại JVM / GC, concurrency hiếm gặp, distributed systems, nội tại Kafka / DB, proxy của Spring, thiết kế hệ thống lớn). Chỉ tài khoản Pro đọc được: lượt dùng thử 3 câu/ngày không mở được, thành viên và khách chỉ thấy tên câu.

Không chắc thì chọn `pro`. Tỉ lệ mong muốn (05/12/2026): khoảng 10% câu `free` (~50 câu tiếng Việt, 2–3 câu Junior nền tảng đầu mỗi chủ đề, cộng câu được link từ email / marketing), khoảng 15–20% `pro_only` (câu khó nhất cuối mỗi chủ đề), còn lại `pro`. Test `src/features/content/access-counts.test.ts` (apps/web) giữ các con số này.

Lần phân loại đầu (26/11/2026): 201 `free` / 246 `pro` trên 447 câu (45%), hai lượt đọc (lượt hai chỉ siết `free` → `pro`).
Lần siết thứ hai (05/12/2026): 50 `free` / 377 `pro` / 89 `pro_only` trên 516 câu, để Pro đáng mua.

## Cách viết đáp án

### Chuẩn "cô đọng cho người mất gốc" (03/12/2026)

Chủ dự án: "nội dung phỏng vấn phải cô đọng, không lan man, kiểu ôn phỏng vấn cho người mất gốc". Chuẩn này **thay** các giới hạn
độ dài bên dưới cho mọi chủ đề đã viết lại (danh sách `cờ `concise: true` trong `_index.md` của chủ đề (test đọc cờ này)` trong `content.test.ts`; bắt đầu bằng `java-core`).
Chủ đề chưa viết lại vẫn theo chuẩn cũ cho tới khi được thêm vào danh sách.

- **Người đọc là người mất gốc.** Tiếng Việt bình dân; thuật ngữ nào cũng giải nghĩa vài chữ ngay lần đầu
  ("immutable (không đổi được)").
- **Giọng theo `docs/writing-voice.md` (28/12/2026).** Mục 1 mở bằng một việc cụ thể trong nghề (một request, một dòng log, một test đỏ, một
  con số), không mở bằng phép so đời thường kiểu "Giống tủ thư nhiều ngăn": 650 trên 778 câu từng mở như vậy và người đọc nhận ra ngay là
  máy viết. Tiêu đề mục gọi tên chuyện xảy ra ("Sáng 28/11 test tự đỏ"), không nhất thiết là câu hỏi. Mẫu: `collections-dsa/hashmap-internals`,
  `caching-redis/cache-aside-pattern`, `testing/unit-test-aaa-junit5`.
- **Thẻ chốt ("Trả lời ngắn")**: 1–2 câu trả lời thẳng + đúng một hình (sơ đồ hoặc bảng, như cũ) + "3 ý phải nói", mỗi ý ≤ 1 dòng
  hiển thị. Phần chữ của thẻ (không tính hình) **≤ 60 từ** (bản en ≤ 70).
- **2–4 mục đánh số**, mỗi mục: một câu trả lời + **một** thứ: code ≤ 6 dòng có kết quả ở comment / danh sách 3–5 dòng / bảng nhỏ.
- **"Câu hỏi nối tiếp"**: 2–3 câu hỏi + đúng một dòng **Bẫy**, mỗi dòng một câu.
- **Cả câu ≤ 340 từ hiển thị** (bản en ≤ 370; `count-words.mjs`, cột `visible`).
- **Không dùng `::::deep`**: thứ không vừa thì **xoá**, không gập (quy tắc của chủ dự án: "delete, don't fold"). Sự kiện thật sự
  quan trọng thì nén vào phần chính. Không bao giờ bỏ tính đúng; sửa sự kiện lỗi thời (Java 25 LTS, Spring Boot 4.x).
- Câu `pro` giữ giá trị "bí kíp" (playbook, đánh đổi) nhưng cùng dạng ngắn này.
- Bản en khớp 1:1 với bản vi (cùng mục, cùng hình, cùng đáp án trắc nghiệm), tiếng Anh tự nhiên.
- Frontmatter giữ nguyên; trắc nghiệm phải trả lời được từ nội dung mới.

Test `content.test.ts` kiểm các giới hạn trên cho chủ đề trong `cờ `concise: true` trong `_index.md` của chủ đề (test đọc cờ này)`. Viết lại xong một chủ đề thì thêm nó vào danh sách.

### Chuẩn "ôn nhanh" (28/11/2026, chủ đề chưa viết lại)

Từ 28/11/2026 mọi đáp án viết theo dạng "ôn nhanh": người đọc lướt được trong 2–3 phút, nhớ được ý chính, chi tiết nâng cao gập lại.
Bản thử đầu tiên (12 câu, dùng làm mẫu khi viết lại các câu còn lại):
`java-core/java-double-equals-vs-equals`, `java-core/equals-hashcode-contract`, `collections-dsa/concurrenthashmap-internals`,
`concurrency/java-virtual-threads`, `spring-boot/spring-bean-scopes-singleton-thread-safety`, `jpa-hibernate/jpa-n-plus-one-problem`,
`transactions/isolation-levels-read-anomalies`, `sql-queries/composite-index-leftmost-prefix`, `caching-redis/cache-avalanche-breakdown`,
`system-design/design-url-shortener`, `behavioral/incident-response-first-15-minutes`, `ai-llm/function-calling-who-executes-tools`.

### Khung (bản vi; bản en giống hệt 1:1)

```markdown
---
(frontmatter giữ nguyên: title, level, access, order, tags, posts, related)
---

## Trả lời ngắn                      ← en: ## Short answer

1–2 câu bình dân, nói được trong 10 giây. In đậm nhiều nhất một từ khoá.

```mermaid                           ← MỘT hình: sơ đồ HOẶC bảng (xem "Thẻ chốt")
flowchart TD
  ...
```

**3 ý phải nói:**                    ← en: **3 points to say:**

1. ...
2. ...
3. ...

## 1. <chuyện cụ thể xảy ra>
## 2. ...                            ← 2–5 mục đánh số "## N. "

## Câu hỏi nối tiếp                  ← en: ## Follow-up questions
- **Câu hỏi?** Một dòng đáp.
- **Bẫy:** hiểu lầm thường gặp      ← en: **Trap:**

::::deep[<tên mô tả nội dung gập>]
Chi tiết nâng cao còn đúng mà không vừa phần trên.
::::
```

### Thẻ chốt (01/12/2026)

Mục "Trả lời ngắn" là thẻ chốt: thứ người ôn nhìn trước tiên, và cũng là mặt sau của thẻ trong Ôn lại / Phỏng vấn thử.
Người ôn phản hồi bản cũ "lan man, khó hình dung": không có hình, ý chính nằm tận cuối bài (Tóm tắt). Nên thẻ chốt có đúng ba phần:

1. **1–2 câu trả lời thẳng**.
2. **Một hình**, chọn theo loại câu:
   - cơ chế, luồng chạy, kiến trúc → sơ đồ ```` ```mermaid ````: `flowchart TD` (dọc, đọc được trên điện thoại) hoặc `sequenceDiagram`
     cho luồng request giữa các bên; tối đa ~6 ô, nhãn ngắn (≤ 5 từ), luôn để nhãn trong `"..."`;
   - so sánh, "chọn cái nào", bảng số liệu → bảng 2–3 cột, 3–5 dòng;
   - không lặp lại nguyên bảng đã có ở mục đánh số; hình phải nói thêm một góc nhìn (luồng, cấu trúc, quyết định).
3. **`**3 ý phải nói:**`** rồi đúng ba dòng `1.` `2.` `3.`: ba điều phải nói ra trong phỏng vấn, mỗi dòng ≤ 2 dòng hiển thị.
   Thay cho mục Tóm tắt cũ ở cuối bài (đã bỏ): ý nào của Tóm tắt không vào được ba ý thì đã có ở mục đánh số.

`content.test.ts` kiểm từng câu: có nhãn, đúng ba ý, đúng một hình, không còn mục Tóm tắt.
Mẫu: `collections-dsa/hashmap-internals` (sơ đồ), `collections-dsa/map-compute-merge-methods` (bảng).

### Mỗi mục đánh số

- Tiêu đề gọi tên chuyện của chính mục đó: "1. Đường đi của `put("cat", 1)`", "2. Entry thứ 13 làm table gấp đôi". Không đặt tiêu đề kiểu "Tổng quan".
- 1–2 câu ngắn, mỗi câu một ý. Thuật ngữ tiếng Anh giữ nguyên, lần đầu kèm giải nghĩa trong ngoặc: "immutable (không đổi được)".
- Sau đó có thể là một trong ba thứ (không bắt buộc, đoạn văn tự đứng được thì thôi):
  - code nhỏ 3–8 dòng, kết quả ghi ở comment cuối dòng: `a == b;  // false (hai object khác nhau)`;
  - danh sách thật (các bước, các lệnh, các nguyên nhân), không mở dòng bằng từ khoá in đậm;
  - bảng so sánh `| Tiêu chí | A | B |`, 3–6 dòng.
- Không đoạn văn dày thuật ngữ. Câu nào dài quá hai dòng thì tách.

### Độ dài và chi tiết

- Bản vi: 250–500 từ hiển thị (`node apps/web/scripts/count-words.mjs src/content/interview/vi/<chủ đề>/<slug>.md`, cột `visible`; không tính code và `::::deep`).
- Viết lại một câu cũ: giữ mọi sự kiện đúng (số liệu, tên API, phiên bản). Cái không vừa phần chính thì chuyển vào `::::deep`, không xoá.
  Sửa sự kiện đã lỗi thời theo tài liệu chính thức (JEP, docs Spring, docs PostgreSQL/MySQL…), mốc hiện tại: Java 25 LTS, Spring Boot 4.x.
- Câu `pro` giữ nguyên giá trị "bí kíp" (playbook, số liệu, đánh đổi): giải thích dễ hiểu đặt trước, playbook nằm trong các mục đánh số hoặc trong `::::deep`.
- Câu behavioral / thiết kế hệ thống: các mục là các bước (`## 1. Làm rõ yêu cầu`, `## 2. Ước lượng`…), có một mục "Câu trả lời mẫu" ngắn (blockquote) hoặc kịch bản theo phút trong `::::deep`.
- Tên khối gập mô tả nội dung ("Bên trong: resize hợp tác, bộ đếm size…"), không ghi "Đi sâu" / "Going deeper": trang đã tự in nhãn "Đào sâu" phía trên.
- Tiếng Việt tự nhiên, không dịch từng chữ; không nhắc khoá học, slide hay nguồn ghi chép.

### Trang hiển thị thế nào (apps/web/src/features/interview/server/parse.ts)

Có ít nhất một tiêu đề `## <số>. ` thì câu được hiểu là dạng mới: mục đầu là khung "Trả lời ngắn"; các mục giữa
hiện thành tiêu đề có neo `#`; mục cuối là khung "Câu hỏi nối tiếp"; khối `::::deep` ở mục cuối được dời lên ngay sau mục đánh số cuối.
Vì vậy luôn giữ đúng thứ tự: Trả lời ngắn (thẻ chốt) → mục đánh số → Câu hỏi nối tiếp (+ `::::deep`). Câu chưa viết lại (ba mục
Trả lời ngắn / Giải thích sâu / Mẹo trả lời) vẫn hiện như cũ.

## Câu đã gộp hoặc bỏ

Đợt lược 28/11/2026 (535 → 502 câu): bỏ câu phỏng vấn thật hầu như không hỏi, gộp câu trùng ý vào câu còn lại
(phần riêng của câu bị gộp chuyển vào một khối `::::deep` và một câu hỏi nối tiếp của câu nhận).
URL cũ không chết: `REMOVED_QUESTIONS` trong `apps/web/scripts/build-interview-redirects.mjs` ghi slug cũ → câu đích,
chạy lại script để sinh `legacy-redirects.json` (proxy 301 cả vi và en). Bỏ thêm câu nào thì ghi vào đó, sửa `related:` của câu khác,
và trỏ đích trong `apps/web/src/features/progress/legacy-question-map.json` sang câu mới.

## Câu trắc nghiệm `quiz:` (01/12/2026)

Tab **Trắc nghiệm** (`/interview/quiz/`) cho người học tự làm thay vì chỉ đọc (chủ dự án: "làm vậy đỡ chán hơn là đọc").
Mỗi câu phỏng vấn có đúng một câu trắc nghiệm trong frontmatter, đặt cuối frontmatter (sau `related:`), vi và en dịch 1:1:

```yaml
quiz:
  question: "Một `@Service` singleton giữ `private User currentUser` gán ở đầu mỗi request. Chuyện gì xảy ra khi có nhiều request cùng lúc?"
  options:
    - "Không sao: Spring tạo một instance riêng cho mỗi request"
    - "Các request ghi đè field của nhau: một instance dùng chung, nên có race condition"
    - "Spring tự đồng bộ hoá mọi method của bean singleton nên chỉ chậm hơn"
    - "Lỗi lúc khởi động vì bean singleton không được có field"
  answer: 1
  why: "Singleton là một instance dùng chung cho mọi thread; Spring không tự khoá gì. State của request phải đi qua tham số hoặc biến cục bộ."
```

- **Hỏi đúng ý chốt** của câu (Trả lời ngắn + 3 ý phải nói), tốt nhất là một tình huống cụ thể hay đoạn code ngắn, không chép lại tên câu.
  Đáp án phải suy ra được từ nội dung của chính câu đó.
- **Đúng 4 lựa chọn, đúng một cái đúng.** Ba cái sai là hiểu nhầm phổ biến, nghe hợp lý, nhưng sai rõ ràng (không phải "cũng đúng một phần").
  Không dùng "Tất cả đều đúng" / "Không đáp án nào". Bốn lựa chọn dài xấp xỉ nhau, cái đúng không được dài nhất một cách lộ liễu.
- `answer` là vị trí 0–3 của lựa chọn đúng; rải đều vị trí trong một chủ đề (trang có xáo lại, nhưng nội dung cũng không được lệch).
- `why`: 1–2 câu, nói vì sao đúng và vì sao cái sai hay bị chọn là sai.
- `wrong` (bắt buộc từ 24/12/2026, trang hiện dưới từng lựa chọn sai sau khi trả lời): đúng ba dòng, mỗi dòng nói vì sao một lựa chọn sai là sai, theo thứ tự
  của `options` và bỏ qua đáp án đúng. Có ở vi thì phải có ở en.
- Giới hạn: câu hỏi ≤ 200 ký tự, mỗi lựa chọn ≤ 140, `why` ≤ 320, mỗi dòng `wrong` ≤ 160. Chữ thường, code trong dấu backtick; chuỗi đặt trong nháy kép.
- `content.test.ts` kiểm: đủ vi/en, đúng 4 lựa chọn khác nhau, `answer` giống nhau ở vi và en, độ dài, và không quá nửa số câu của một chủ đề có đáp án cùng vị trí.
