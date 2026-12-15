---
title: "Đánh giá output LLM: test tập vàng, LLM-as-judge và prompt regression"
description: "Unit test không assert được trên văn bản tự do: dựng tập vàng, xếp tầng kiểm cứng, so tham chiếu và LLM-as-judge, hiệu chỉnh judge với nhãn người, chặn prompt mới làm câu trả lời tệ đi trong CI."
date: 2026-11-27
area: spring
level: senior
access: pro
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
- **Tập vàng**: 100–300 câu hỏi thật kèm đáp án hoặc tiêu chí, chia theo nhóm (slice), sửa dần từ sự cố.
- Xếp tầng: kiểm cứng rẻ và chắc trước, LLM-as-judge sau, người chấm mẫu để hiệu chỉnh judge.
- Judge có thiên lệch (thích câu dài, thích chính mình); dùng rubric có/không, model khác họ, đo độ khớp với người.
- Đổi prompt, model hay cách lấy tài liệu đều là thay đổi code: chạy tập vàng trước khi merge.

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

## 1. Vấn đề

Team sửa prompt bot hỗ trợ cho "thân thiện hơn". 312 unit test vẫn xanh vì model đã được mock. Một tuần sau, 18% câu trả lời về hoàn tiền nói "30 ngày" trong khi chính sách là 14 ngày.

## 2. Ý chính

Code quanh LLM test được như mọi code khác. **Hành vi** của prompt cộng model chỉ đo được bằng thống kê trên một tập case: văn bản tự do thì chấm theo tiêu chí, không tất định thì đo tỉ lệ, thay đổi lan rộng thì so **từng slice** với bản cũ. Cổng merge so với **baseline** (bản đang chạy), không so với 100%.

| Cách kiểm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Kiểm cứng (schema, regex, có trích nguồn, độ dài) | output có cấu trúc, quy tắc rõ | đánh giá giọng văn, độ đúng ý |
| So tham chiếu | có đáp án duy nhất: "14 ngày", "SKU-889" | câu hỏi mở |
| Embedding similarity | lọc nhanh case lệch xa | quyết định đạt/trượt: sai một con số vẫn rất "giống" |
| LLM-as-judge theo rubric | đúng ý, bám tài liệu, đúng giọng | chưa hiệu chỉnh với người |
| Người chấm | hiệu chỉnh judge, trước bản lớn | mỗi PR |

## 3. Trong Java

```java
@Tag("llm-eval")   // chạy khi PR đổi prompt/model, và hằng đêm
@SpringBootTest
class RefundAnswerEvalTest {
    @Autowired ChatClient support;                                 // prompt và model đang thử
    @Autowired @Qualifier("judge") ChatClient.Builder judgeModel;  // model khác họ

    @Test
    void refundAnswersStayAboveBaseline() {
        var judge = FactCheckingEvaluator.builder(judgeModel).build();
        List<GoldenCase> cases = Golden.load("golden/refund.jsonl");   // 200 case
        List<String> failed = new ArrayList<>();
        for (GoldenCase c : cases) {
            String answer = support.prompt().user(c.question()).call().content();
            boolean ok = answer.contains(c.mustCite())                 // kiểm cứng trước
                    && judge.evaluate(new EvaluationRequest(c.question(), List.of(new Document(c.policyText())), answer)).isPass();
            if (!ok) failed.add(c.id());
        }
        double passRate = 1 - (double) failed.size() / cases.size();
        assertThat(passRate).as("failed: %s", failed).isGreaterThanOrEqualTo(0.95); // baseline 0,96
    }
}
```

Ngôn ngữ khác: Python có promptfoo, DeepEval, Ragas; Node.js dùng promptfoo.

::::deep[Judge thiên lệch thế nào, và nhiễu với 200 case]
- **Thiên lệch** hay gặp: thích câu dài, thích văn phong của chính model đó, bị ảnh hưởng bởi thứ tự khi so hai câu, dễ dãi khi rubric mơ hồ. Chữa: rubric có/không từng tiêu chí, model judge khác họ, đảo thứ tự khi so cặp.
- **Hiệu chỉnh**: người gắn nhãn 50–100 case, đo tỉ lệ judge khớp với người. Khớp thấp thì sửa rubric trước khi tin judge.
- **Nhiễu**: 200 case, mỗi case lệch 1 là 0,5 điểm; chạy lại cùng prompt cũng dao động vài điểm. Ngưỡng nên là "không slice nào giảm quá 3 điểm", và chạy lặp khi kết quả sát ngưỡng.
- **Tập ẩn**: giữ một phần case không dùng khi sửa prompt, để không "học thuộc" tập vàng.
- Ghim phiên bản model có ngày cụ thể; alias kiểu `-latest` làm model đổi mà không ai deploy.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh câu hỏi biến thể từ case thật, viết harness đọc JSONL, viết rubric nháp, tóm tắt case trượt theo nhóm lỗi.

**Tự kiểm trong code AI viết:**

- [ ] Đáp án mong đợi do người duyệt, không chép từ output hiện tại.
- [ ] Judge nhận câu hỏi, chính sách hoặc ngữ cảnh, câu trả lời; không đưa câu trả lời vào chỗ ngữ cảnh.
- [ ] Judge dùng model khác họ, đã đo khớp với nhãn người.
- [ ] Assert trên tỉ lệ đạt so với baseline, có kết quả theo slice và danh sách id trượt.
- [ ] Test gọi model thật có tag riêng, không chạy ở mọi lần build cục bộ.

## 5. Bài tập

### Bài 1: Duyệt test đánh giá

AI ghi "kiểm câu trả lời bám đúng sự thật bằng FactCheckingEvaluator". Test xanh 100% kể cả khi bạn cố tình sửa prompt cho trả lời sai. Vì sao?

```java
String answer = support.prompt().user(c.question()).call().content();
var verdict = FactCheckingEvaluator.builder(ChatClient.builder(chatModel)).build()
        .evaluate(new EvaluationRequest(c.question(), List.of(new Document(answer)), answer));
assertThat(verdict.isPass()).isTrue();
```

::::deep[Lời giải Bài 1]
`FactCheckingEvaluator` kiểm câu trả lời có được các tài liệu trong `dataList` ủng hộ không (nó không đọc `userText`). Test đưa **chính câu trả lời** vào làm tài liệu, nên câu nào cũng tự ủng hộ chính nó. Lỗi phụ: judge dùng cùng `chatModel` với model sinh câu trả lời.

Sửa: `new EvaluationRequest(c.question(), List.of(new Document(c.policyText())), answer)`, judge là model khác họ. Chứng minh: thêm case đối chứng có câu trả lời sai cố định ("30 ngày"), assert judge trả `isPass() == false`. Harness đánh giá cũng cần một test đỏ trước.
::::

### Bài 2: Đọc kết quả regression

Không ai đổi prompt hay code, nhưng bản chạy đêm: tổng từ 94% xuống 90%; slice "không dấu" từ 91% xuống 64%, các slice khác giữ nguyên. Trace cho thấy `gen_ai.response.model` đổi từ `...-2026-05-01` sang `...-2026-09-12` từ hai hôm trước. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- Cấu hình gọi model bằng alias, provider chuyển alias sang bản mới, bản mới kém với tiếng Việt không dấu. Đây là một "deploy" bạn không làm.
- 15 phút: ghim model về phiên bản có ngày cụ thể (`...-2026-05-01`).
- Sửa gốc: luôn ghim phiên bản; nâng model là một PR chạy tập vàng đầy đủ; cảnh báo khi `gen_ai.response.model` khác giá trị mong đợi.
::::

## Tóm tắt

- Unit test mock model không đo được chất lượng output; tập vàng mới đo được.
- Tập vàng có slice, đáp án do người duyệt, có tập ẩn.
- Kiểm cứng trước, LLM-as-judge sau, người chấm để hiệu chỉnh judge.
- Cổng merge so baseline theo từng slice, không so với 100%.
- Ghim phiên bản model; đổi model là một thay đổi code.

Đọc thêm: [Observability cho LLM call](/posts/observability-cho-llm-call).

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
