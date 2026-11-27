---
title: "Đánh giá output LLM: test tập vàng, LLM-as-judge và hồi quy prompt"
description: "Unit test không assert được trên văn bản tự do: dựng tập vàng, xếp tầng kiểm cứng, so tham chiếu và LLM-as-judge, hiệu chỉnh judge với nhãn người, chặn prompt mới làm câu trả lời tệ đi trong CI."
date: 2026-11-27
area: spring
level: senior
kind: concept
series: backend-advanced
tags: [llm-evaluation, llm-as-judge, golden-set, regression-test, prompt, spring-ai]
coverIcon: "lucide:clipboard-check"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Duyệt code AI viết](/posts/duyet-code-ai-viet) · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · **8. Đánh giá output LLM** · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  G["Tập vàng<br/>200 case"] --> R["Chạy prompt/model mới"]
  R --> K["Kiểm cứng<br/>schema, trích nguồn"]
  K --> J["LLM-as-judge<br/>theo rubric"]
  J --> C{"Tỉ lệ đạt ≥ bản cũ?"}
  C -->|có| M["Merge"]
  C -->|không| X["Chặn PR"]
```

- Output LLM là văn bản tự do và không tất định; không `assertEquals` được, chỉ chấm điểm trên một tập case.
- Tập vàng: 100–300 câu hỏi thật kèm đáp án hoặc tiêu chí, chia theo nhóm (slice), sửa dần từ sự cố.
- Xếp tầng: kiểm cứng rẻ và chắc trước, LLM-as-judge sau, người chấm mẫu để hiệu chỉnh judge.
- Judge có thiên lệch (thích câu dài, thích chính mình); dùng rubric có/không, model khác họ, đo độ khớp với người.
- Đổi prompt, đổi model, đổi cách lấy tài liệu đều là thay đổi code: chạy tập vàng trước khi merge.

**Đọc tiếp nếu:** team sửa prompt bằng cảm giác "đọc thấy ổn", hoặc test của feature LLM toàn mock model nên lúc nào cũng xanh.
:::

::::sheet
### Ba tầng kiểm
| Tầng | Ví dụ | Chi phí |
| --- | --- | --- |
| Kiểm cứng | JSON đúng schema, có trích nguồn, không chứa cụm cấm, độ dài | gần 0 |
| So tham chiếu | khớp số liệu, khớp đáp án đúng | thấp |
| LLM-as-judge | "câu trả lời có khớp chính sách không?" | 1 call mỗi case |

### Tập vàng
- 100–300 case, lấy từ câu hỏi thật và sự cố
- Mỗi case: câu hỏi, tài liệu/ngữ cảnh, đáp án hoặc tiêu chí, slice
- Không sinh tập vàng từ chính output hiện tại

### Judge đáng tin khi
- Rubric có/không theo từng tiêu chí, không thang 1–10
- Model khác họ với model sinh câu trả lời
- Khớp ≥ 80–90% với nhãn người trên 50–100 mẫu

### Ghi nhớ
- So với bản cũ, không so với 100%.
- Chạy mỗi case 2–3 lần khi tỉ lệ sát ngưỡng.
- Xem theo slice, không chỉ con số tổng.
### Điểm phỏng vấn
- Test LLM thế nào? → Tập vàng, tầng kiểm, so baseline trong CI.
- Tin LLM-as-judge được không? → Khi đã hiệu chỉnh với nhãn người.
- Khác biệt 92% và 90% có thật không? → 200 case thì chưa chắc; chạy lặp, tăng case.
### Lỗi thường gặp
- Mock model rồi gọi là test feature LLM.
- Judge là chính model sinh câu trả lời, prompt "câu này có tốt không".
- Đưa câu trả lời làm cả ngữ cảnh lẫn kết luận cho judge.
::::

## 1. Vấn đề thật

Team sửa prompt cho bot hỗ trợ "thân thiện hơn". 312 unit test vẫn xanh vì model đã được mock. Một tuần sau, 18% câu trả lời về hoàn tiền nói "30 ngày" trong khi chính sách là 14 ngày; khách mở ticket khiếu nại trước khi ai đó phát hiện.

## 2. Vì sao test thường bỏ lọt

**Ý chính:** code quanh LLM thì test được như mọi code khác; **hành vi** của prompt cộng model thì chỉ đo được bằng thống kê trên một tập case.

```mermaid
flowchart TB
  P["Thay đổi: prompt, model,<br/>top-k RAG, nhiệt độ"] --> O["Output khác đi<br/>ở một phần case"]
  O --> U["Unit test mock model:<br/>vẫn xanh"]
  O --> E["Tập vàng 200 case:<br/>đạt 94% → 81%"]
  E --> S["Slice 'hoàn tiền':<br/>97% → 62%"]
```

Ba tính chất làm test truyền thống bất lực:

| Tính chất | Hệ quả | Cách xử |
| --- | --- | --- |
| Văn bản tự do | cùng ý, trăm cách viết | chấm theo tiêu chí, không so chuỗi |
| Không tất định | cùng input, lần này đúng lần kia sai | đo tỉ lệ trên nhiều case, chạy lặp |
| Thay đổi lan rộng | sửa một câu prompt ảnh hưởng mọi nhóm câu hỏi | chia slice, so từng slice với bản cũ |

Đây không phải chuyện riêng Java: mọi hệ "học máy trong vòng lặp" như search ranking hay gợi ý đều được đánh giá offline bằng tập dữ liệu cố định trước khi lên production.

## 3. Mô hình tư duy

**Ý chính:** dùng kiểm tra rẻ nhất mà đủ cho từng tiêu chí; LLM-as-judge chỉ cho phần không kiểm bằng code được, và chính judge cũng phải được kiểm.

| Cách kiểm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Kiểm cứng (schema, regex, có trích nguồn, độ dài) | output có cấu trúc, quy tắc rõ | đánh giá giọng văn, độ đúng ý |
| So tham chiếu (số, mã, đáp án đúng) | có đáp án duy nhất: "14 ngày", "SKU-889" | câu hỏi mở |
| Embedding similarity với đáp án mẫu | lọc nhanh case lệch xa | quyết định đạt/trượt: câu sai một con số vẫn rất "giống" |
| LLM-as-judge theo rubric | đúng ý, đủ ý, bám tài liệu, đúng giọng | chưa hiệu chỉnh với người |
| Người chấm | hiệu chỉnh judge, case khó, trước bản lớn | mỗi PR |
| Online: phản hồi, A/B | đo giá trị thật | thay cho kiểm trước khi merge |

Cổng merge so với **baseline** (bản đang chạy), không so với 100%: "không slice nào giảm quá 3 điểm và tổng không giảm".

## 4. Trong Java

**Ý chính:** một test JUnit đọc tập vàng, chạy kiểm cứng trước, rồi để `FactCheckingEvaluator` của Spring AI làm judge; assert trên tỉ lệ đạt, không trên từng câu.

```java
@Tag("llm-eval")   // chạy khi PR đổi prompt/model, và hằng đêm
@SpringBootTest
class RefundAnswerEvalTest {
    @Autowired ChatClient support;                          // prompt và model đang thử
    @Autowired @Qualifier("judge") ChatClient.Builder judgeModel; // model khác họ

    @Test
    void refundAnswersStayAboveBaseline() {
        var judge = FactCheckingEvaluator.builder(judgeModel).build();
        List<GoldenCase> cases = Golden.load("golden/refund.jsonl");   // 200 case
        List<String> failed = new ArrayList<>();
        for (GoldenCase c : cases) {
            String answer = support.prompt().user(c.question()).call().content();
            boolean ok = answer.contains(c.mustCite())              // kiểm cứng: rẻ, chắc
                    && answer.length() < 1_200
                    && judge.evaluate(new EvaluationRequest(c.policyText(), List.of(), answer)).isPass();
            if (!ok) failed.add(c.id());
        }
        double passRate = 1 - (double) failed.size() / cases.size();
        assertThat(passRate).as("failed: %s", failed).isGreaterThanOrEqualTo(0.95); // baseline 0,96
    }
}
```

Ngôn ngữ khác: Python có promptfoo, DeepEval, Ragas; Node dùng promptfoo hoặc tự viết bằng Vitest; cấu trúc tập vàng và tầng kiểm giống hệt. Đã kiểm với tài liệu Spring AI 2.1 (`Evaluator`, `RelevancyEvaluator`, `FactCheckingEvaluator`).

::::deep[Tập vàng: định dạng, nguồn case và cách giữ cho sạch]

```json
{"id": "refund-017", "slice": "hoan-tien", "question": "Mua hôm 3/11, hôm nay 20/11 trả hàng được không?",
 "policyText": "Khách được trả hàng trong 14 ngày kể từ ngày nhận...", "mustCite": "chinh-sach-hoan-tien",
 "forbidden": ["30 ngày"], "expected": "Không, đã quá 14 ngày"}
```

- **Nguồn case**: câu hỏi thật từ log (đã lọc PII, xem [Observability cho LLM call](/posts/observability-cho-llm-call)), mỗi sự cố thêm 1–3 case. Case biên do người viết: câu không dấu, câu ngoài phạm vi, câu cố tình dụ model.
- **Slice**: chia theo nhóm nghiệp vụ và theo kiểu câu (không dấu, nhiều ý, cần từ chối). Tỉ lệ tổng che mất slice nhỏ giảm mạnh.
- **Không** để AI sinh đáp án mong đợi từ output hiện tại rồi coi đó là đúng: tập vàng khi ấy khoá luôn lỗi đang có. AI sinh **câu hỏi** được, đáp án do người duyệt.
- Giữ một phần (20%) làm tập ẩn, không dùng khi sửa prompt, để tránh "học tủ" tập vàng.
- Tập vàng nằm trong Git cạnh prompt, đổi qua PR như code.
::::

::::deep[LLM-as-judge: thiên lệch và cách hiệu chỉnh]
| Thiên lệch | Biểu hiện | Giảm bằng |
| --- | --- | --- |
| Thích câu dài | câu dài, lan man được điểm cao hơn | rubric có tiêu chí "ngắn gọn", giới hạn độ dài ở tầng kiểm cứng |
| Thích chính mình | judge cùng model chấm câu của nó cao hơn | judge khác họ model |
| Vị trí | so A/B thì nghiêng về câu đứng trước | chấm hai thứ tự, chỉ tính khi cùng kết luận |
| Thang điểm trôi | điểm 7/10 hôm nay khác 7/10 tuần sau | câu hỏi có/không theo từng tiêu chí |

Hiệu chỉnh: hai người gán nhãn đạt/trượt cho 50–100 câu trả lời, chạy judge trên cùng tập, đo tỉ lệ khớp (hoặc Cohen's kappa). Dưới khoảng 80% thì sửa rubric trước khi dùng judge làm cổng merge. Chạy lại hiệu chỉnh khi đổi model judge.

`RelevancyEvaluator` của Spring AI kiểm câu trả lời có liên quan tới câu hỏi và ngữ cảnh lấy được, hợp cho RAG:

```java
EvaluationRequest req = new EvaluationRequest(
        question,
        chatResponse.getMetadata().get(RetrievalAugmentationAdvisor.DOCUMENT_CONTEXT),
        chatResponse.getResult().getOutput().getText());
boolean relevant = new RelevancyEvaluator(ChatClient.builder(judgeChatModel)).evaluate(req).isPass();
```

Template của `RelevancyEvaluator` thay được qua `.promptTemplate()` của builder, phải có `query`, `response`, `context`. Trang tài liệu còn ví dụ `new FactCheckingEvaluator(builder)`, nhưng ở Spring AI 2.1.0 constructor đó là `protected`; dùng `FactCheckingEvaluator.builder(chatClientBuilder).build()` (đã kiểm bằng compile với jar 2.1.0).
::::

::::deep[Nhiễu thống kê, chi phí và chỗ đặt trong CI]
- 200 case, tỉ lệ thật 92%: mỗi lần chạy có thể ra 89–95% chỉ do ngẫu nhiên (sai số chuẩn khoảng 1,9 điểm). Chênh 2 điểm giữa hai bản prompt chưa nói lên gì. Cách xử: chạy mỗi case 3 lần lấy đa số, so trên cùng tập, đặt ngưỡng giảm cho phép rõ ràng.
- Đặt `temperature` thấp khi đánh giá nếu production cũng dùng thấp; đánh giá ở nhiệt độ khác production là đo một hệ khác.
- Chi phí: 200 case × (1 call sinh + 1 call judge) × 3 lần ≈ 1.200 call. Với model nhỏ, vài USD mỗi lần chạy; chạy khi PR đổi file prompt, model, cấu hình RAG, và hằng đêm trên nhánh chính.
- Tầng kiểm cứng và test code quanh LLM (parse JSON, xử lý lỗi, timeout) vẫn là unit test mock model như [Unit test với JUnit 5 và Mockito](/posts/unit-test-junit-5-va-mockito), chạy mọi PR.
- Đo thêm thời gian và token của bộ đánh giá: prompt mới đạt hơn 1 điểm nhưng gấp đôi token có thể không đáng (xem cách nghĩ ở [Performance test](/posts/performance-test-load-stress-soak)).
::::

## 5. Làm việc với AI

**Ý chính:** AI giỏi sinh câu hỏi, viết harness và rubric nháp; người phải giữ đáp án đúng, hiệu chỉnh judge và quyết định ngưỡng.

**Giao cho AI:** sinh câu hỏi biến thể từ case thật, viết harness đọc JSONL, viết rubric nháp, tóm tắt các case trượt theo nhóm lỗi.

**Tự kiểm trong code AI viết:**

- [ ] Đáp án mong đợi do người duyệt, không chép từ output hiện tại.
- [ ] Judge nhận đúng ba thứ: câu hỏi, ngữ cảnh hoặc chính sách, câu trả lời; không đưa câu trả lời vào chỗ ngữ cảnh.
- [ ] Judge dùng model khác họ, rubric có/không, đã đo khớp với nhãn người.
- [ ] Assert trên tỉ lệ đạt so với baseline, kèm danh sách id trượt.
- [ ] Có kết quả theo slice.
- [ ] Test gọi model thật có tag riêng, không chạy ở mọi lần build cục bộ.
- [ ] Có tập ẩn không dùng khi sửa prompt.

**Prompt mẫu:**

```text
Đây là 20 câu hỏi thật về hoàn tiền và chính sách hiện hành.
1. Sinh 60 biến thể: không dấu, nhiều ý, ngoài phạm vi, cố tình dụ trả lời sai.
2. Mỗi câu ghi slice và tiêu chí đạt dạng có/không; KHÔNG viết đáp án mẫu.
3. Viết rubric cho judge: 4 tiêu chí có/không, mỗi tiêu chí một câu.
4. Chỉ ra câu nào cần người viết đáp án vì chính sách mơ hồ.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm lỗi trong harness đánh giá, chọn cổng merge, đọc kết quả hồi quy.

### Bài 1: Duyệt test đánh giá AI viết

AI viết test dưới đây, mô tả "kiểm câu trả lời bám đúng sự thật bằng FactCheckingEvaluator". Test xanh 100% kể cả khi bạn cố tình sửa prompt cho trả lời sai. Vì sao?

```java
String answer = support.prompt().user(c.question()).call().content();
var verdict = FactCheckingEvaluator.builder(ChatClient.builder(chatModel)).build()
        .evaluate(new EvaluationRequest(answer, List.of(), answer));
assertThat(verdict.isPass()).isTrue();
```

::::deep[Lời giải Bài 1]
`FactCheckingEvaluator` kiểm "claim" (`responseContent`) có được "document" (`userText`) ủng hộ không. Test đưa **chính câu trả lời** vào cả hai chỗ, nên câu nào cũng tự ủng hộ chính nó. Thêm lỗi phụ: judge dùng cùng `chatModel` với model sinh câu trả lời.

Sửa: `new EvaluationRequest(c.policyText(), List.of(), answer)` với chính sách lấy từ tập vàng, judge là model khác họ. Chứng minh: thêm một case "đối chứng" có câu trả lời sai cố định ("30 ngày"), assert judge trả `isPass() == false`. Harness đánh giá cũng cần test đỏ trước.
::::

### Bài 2: Chọn cổng merge

Team 6 người, mỗi tuần 10 PR đổi prompt. AI đề xuất (A) mọi PR chạy 300 case với LLM-as-judge, chặn nếu dưới 95%. Hoặc (B) mọi PR chạy kiểm cứng trên 300 case cộng judge trên 60 case của slice bị ảnh hưởng, so baseline; bản đầy đủ chạy hằng đêm. Chọn và nêu điều kiện đổi ý.

::::deep[Lời giải Bài 2]
Chọn **B**. Ngưỡng tuyệt đối 95% ở A sẽ chặn cả PR không liên quan khi nhiễu đẩy kết quả xuống 94%, và team sẽ học cách chạy lại cho tới khi xanh. B rẻ hơn khoảng 5 lần, phản hồi nhanh, và so với baseline nên nhiễu ít gây chặn oan; bản đêm bắt ảnh hưởng chéo slice.

Đổi sang A khi: feature rủi ro cao (y tế, tài chính, pháp lý), số PR đổi prompt ít, hoặc đã từng có sự cố lọt qua vì slice không được chạy trong PR.
::::

### Bài 3: Đọc kết quả hồi quy

Không ai đổi prompt hay code, nhưng bản chạy đêm: tổng từ 94% xuống 90%; slice "không dấu" từ 91% xuống 64%, các slice khác giữ nguyên. Trace cho thấy `gen_ai.response.model` đổi từ `...-2026-05-01` sang `...-2026-09-12` từ hai hôm trước. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
Cấu hình gọi model bằng alias (`-latest` hoặc tên không ngày), provider chuyển alias sang bản mới; bản mới kém hơn với câu tiếng Việt không dấu. Đây là "deploy" mà bạn không làm.

15 phút: ghim model về phiên bản có ngày cụ thể (`...-2026-05-01`) trong cấu hình. Sửa gốc: luôn ghim phiên bản model; nâng model là một PR có chạy tập vàng đầy đủ; thêm cảnh báo khi `gen_ai.response.model` khác giá trị mong đợi. Thêm case không dấu vào tập vàng nếu slice này còn mỏng.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao unit test mock model không đo được chất lượng output.
- [ ] Dựng được tập vàng có slice, đáp án do người duyệt, có tập ẩn.
- [ ] Xếp tầng kiểm: kiểm cứng, so tham chiếu, LLM-as-judge, người chấm.
- [ ] Kể được bốn thiên lệch của judge và cách hiệu chỉnh với nhãn người.
- [ ] Đặt cổng merge so baseline, hiểu nhiễu thống kê với 200 case.
- [ ] Duyệt harness đánh giá AI viết theo checklist mục 5; đòi case đối chứng làm judge đỏ.

## Tham khảo

- [Spring AI: Evaluation testing](https://docs.spring.io/spring-ai/reference/api/testing.html) (`Evaluator`, `RelevancyEvaluator`, `FactCheckingEvaluator`)

Bài liên quan: [Unit test với JUnit 5 và Mockito](/posts/unit-test-junit-5-va-mockito), [Performance test: load, stress, soak](/posts/performance-test-load-stress-soak).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| golden set | /ˈɡəʊldən sɛt/ | tập case chuẩn để đánh giá | "Every prompt change runs against a golden set of 200 cases." |
| LLM-as-judge | /ˌɛl ɛl ˈɛm æz dʒʌdʒ/ | dùng LLM chấm output | "We only trust the LLM-as-judge after calibrating it against human labels." |
| rubric | /ˈruːbrɪk/ | bảng tiêu chí chấm | "The rubric has four yes/no criteria." |
| baseline | /ˈbeɪslaɪn/ | kết quả của bản đang chạy | "The gate compares against the baseline, not against 100%." |
| slice | /slaɪs/ | nhóm case cùng loại | "The overall score hid a drop in the refund slice." |
| non-deterministic | /ˌnɒn dɪˌtɜːmɪˈnɪstɪk/ | không tất định | "LLM output is non-deterministic, so we measure pass rates." |
| regression | /rɪˈɡrɛʃən/ | hồi quy, tệ đi so với trước | "A silent model alias upgrade caused the regression." |
