---
title: "Đánh giá output LLM: test tập vàng, LLM-as-judge và prompt regression"
description: "Sửa prompt cho bot nói năng thân thiện hơn, 312 unit test vẫn xanh, rồi 18% câu trả lời về hoàn tiền sai số ngày. Cách dựng một tập câu hỏi thật, chấm bằng gì trước gì sau, và đọc con số 95% cho đúng."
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
Unit test giả lập model thì không biết được câu trả lời hay hay dở. Thứ đo được là một tập khoảng 200 câu hỏi thật có đáp án do người duyệt, chạy lại mỗi khi đổi prompt, đổi model hay đổi cách lấy tài liệu. Kiểm bằng code những gì kiểm được, phần còn lại nhờ một model khác chấm, và luôn so với bản đang chạy.
:::

::::sheet
### Ba tầng kiểm output LLM
Kiểm bằng code trước vì rẻ, phần còn lại nhờ model chấm.

| Tầng | Ví dụ | Chi phí |
| --- | --- | --- |
| Kiểm bằng code | JSON đúng schema, có trích nguồn | gần 0 |
| So với đáp án | đúng số liệu, đúng đáp án | thấp |
| LLM-as-judge | "câu trả lời có khớp chính sách không?" | 1 lần gọi mỗi câu |

### Golden set gồm những gì
**Golden set** là bộ câu hỏi thật có đáp án do người duyệt.

- Lấy 100–300 câu từ log và những lần bot sai
- Mỗi câu có tài liệu, đáp án hoặc tiêu chí
- Không lấy output hiện tại làm đáp án

### Điều kiện để tin LLM-as-judge
**LLM-as-judge** là dùng model khác để chấm câu trả lời.

- Mỗi tiêu chí chấm đạt hoặc không đạt
- Model chấm khác họ với model trả lời
- Khớp từ 80% với người chấm trên 50–100 câu

### Ghi nhớ
- So với bản đang chạy, đừng đòi 100%.
- Chạy lại 2–3 lần khi tỉ lệ đạt sát ngưỡng.
- Xem tỉ lệ đạt của từng nhóm câu hỏi.
### Điểm phỏng vấn
- Test tính năng LLM thế nào? → Chạy golden set trong CI và so với baseline.
- Có tin LLM-as-judge được không? → Được, khi đã đối chiếu với người chấm.
- 92% có hơn 90% không? → 200 câu thì chưa chắc, cần chạy lại hoặc thêm câu.
### Lỗi thường gặp
- Mock model rồi coi như đã test câu trả lời.
- Dùng chính model trả lời để chấm, tiêu chí mơ hồ.
- Đưa chính câu trả lời làm tài liệu đối chiếu.
::::

Ai đó trong team sửa prompt của bot hỗ trợ cho "thân thiện hơn". Đọc thử năm câu thấy ổn, 312 unit test đều xanh, merge. Một tuần sau mới có người để ý: 18% câu trả lời về hoàn tiền nói khách có 30 ngày, trong khi chính sách là 14.

Các test kia không sai. Chúng giả lập model, nên chỉ kiểm được phần code quanh nó: gọi đúng chưa, lỗi thì xử lý ra sao. Còn câu chữ model viết ra thì chưa ai kiểm.

## Xây golden set từ câu hỏi thật của khách

Cùng một prompt, chạy hai lần ra hai câu khác nhau, nên `assertEquals` không dùng được. Thay vào đó, hãy đo tỉ lệ trả lời đúng: lấy khoảng 200 câu khách từng hỏi, mỗi câu kèm đáp án hoặc tiêu chí, rồi đếm xem bot đúng bao nhiêu câu. Bộ câu hỏi này gọi là tập vàng (golden set).

Câu hỏi lấy từ log thật và từ những lần bot trả lời sai. Chia theo nhóm, ví dụ hoàn tiền, giao hàng, câu gõ không dấu, vì con số chung hay che mất một nhóm đang tệ đi. Đáp án phải có người đọc và duyệt. Lấy luôn câu trả lời hiện tại làm đáp án thì nhanh, nhưng câu nào bot đang trả lời sai thì cái sai đó cũng thành đáp án. Cũng nên cất riêng vài chục câu, không xem tới khi sửa prompt, để biết prompt mới có đúng cả với những câu bạn chưa nhìn thấy không.

## Chấm câu trả lời bằng code và LLM-as-judge

Nên kiểm bằng code trước, vì nhiều lỗi chỉ cần code thường là phát hiện được. Câu trả lời về hoàn tiền phải có "14 ngày", JSON phải đúng schema, phải có link tới nguồn. Phần này gần như không tốn chi phí, và cùng một câu trả lời thì luôn cho cùng kết quả.

So độ giống bằng embedding thì nên tránh khi quyết định đúng sai. "Bạn có 30 ngày để hoàn tiền" và "Bạn có 14 ngày để hoàn tiền" có embedding rất gần nhau, trong khi số ngày, phần quan trọng nhất, lại khác nhau.

Những gì còn lại, như có bám chính sách không, thì nhờ một model khác chấm, gọi là LLM-as-judge:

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

Model chấm cũng có thiên lệch (bias). Nó hay chấm cao những câu dài, câu có văn phong giống nó, và dễ cho đạt khi tiêu chí mơ hồ. Vì vậy hãy hỏi từng tiêu chí có đạt hay không thay vì cho điểm từ 1 tới 10, và dùng model khác họ với model đang được đánh giá. Trước khi tin, để người chấm tay 50 tới 100 câu rồi xem hai bên khớp bao nhiêu. Dưới 80% thì phải sửa tiêu chí trước khi dùng.

## So tỉ lệ đạt với baseline trước khi merge

Giả sử bản mới đạt 95%, còn bản đang chạy (baseline) đạt 96%. Với 200 câu, riêng sai số ngẫu nhiên đã làm kết quả xê dịch khoảng 1,5 điểm phần trăm mỗi chiều, nên chênh một điểm chưa đủ để kết luận bản mới kém hơn. Nhóm chỉ có 25 câu thì sai thêm một câu đã mất 4 điểm. Gặp kết quả sát ngưỡng thì chạy lại hai ba lần, hoặc thêm câu hỏi cho nhóm đó, rồi mở danh sách câu trượt ra đọc.

Ngưỡng để chặn PR là kết quả của bản đang chạy trên production. Đừng đòi 100%, vì bản hiện tại cũng không đạt:

```mermaid
flowchart LR
  G["Tập vàng<br/>200 case"] --> R["Chạy prompt/model mới"]
  R --> K["Kiểm cứng<br/>schema, trích nguồn"]
  K --> J["LLM-as-judge<br/>theo rubric"]
  J --> C{"Tỉ lệ đạt ≥ bản cũ?"}
  C -->|có| M["Merge"]
  C -->|không| X["Chặn PR"]
```

Chạy hết 200 câu tốn tiền và mất vài phút, nên để nó sau một tag riêng, chỉ chạy khi PR đụng tới prompt, model hay phần tìm tài liệu, cộng một lần mỗi đêm. Lần chạy đêm có lý do của nó: có những thay đổi không đi qua PR nào.

Tên model là một trong số đó. Vài provider có tên dạng `-latest`, hôm nay trỏ bản này, tháng sau trỏ bản khác. Hãy ghi rõ phiên bản trong cấu hình. Với Claude thì mỗi mã như `claude-sonnet-5-6` đã là một bản cố định. Lên bản mới là một PR, và phải chạy qua golden set như mọi PR đổi prompt.

## Bài tập

### Bài 1: Tìm lỗi test FactCheckingEvaluator luôn xanh

AI viết test "kiểm câu trả lời bám đúng sự thật bằng FactCheckingEvaluator". Bạn cố tình sửa prompt cho bot trả lời sai, test vẫn xanh 100%. Vì sao?

```java
String answer = support.prompt().user(c.question()).call().content();
var verdict = FactCheckingEvaluator.builder(ChatClient.builder(chatModel)).build()
        .evaluate(new EvaluationRequest(c.question(), List.of(new Document(answer)), answer));
assertThat(verdict.isPass()).isTrue();
```

::::deep[Lời giải Bài 1]
`FactCheckingEvaluator` hỏi model chấm rằng câu trả lời có được tài liệu đi kèm ủng hộ không. Nó không đọc câu hỏi. Test này đưa chính câu trả lời vào làm tài liệu, nên câu nào cũng tự ủng hộ mình. Ngoài ra model chấm lại chính là model đang được đánh giá.

Sửa: truyền chính sách vào, `new EvaluationRequest(c.question(), List.of(new Document(c.policyText())), answer)`, và dùng model khác họ để chấm.

Muốn chắc lần này nó chấm thật, thêm một câu trả lời sai cố định ("30 ngày") và kiểm rằng kết quả là `isPass() == false`. Bộ chấm phải báo trượt được một câu sai thì kết quả đạt của nó mới đáng tin.
::::

### Bài 2: Tìm nguyên nhân điểm đánh giá LLM giảm

Không ai sửa prompt hay code. Bản chạy đêm tụt từ 94% xuống 90%, riêng nhóm câu không dấu từ 91% xuống 64%, các nhóm khác giữ nguyên. Trace cho thấy `gen_ai.response.model` đổi từ `...-2026-05-01` sang `...-2026-09-12` từ hai hôm trước. Giải thích, việc làm ngay, và cách để lần sau không lặp lại.

::::deep[Lời giải Bài 2]
Cấu hình đang gọi model bằng một tên chung, và provider vừa trỏ tên đó sang bản mới. Bản mới kém hơn với tiếng Việt không dấu. Production đã đổi model mà team không hề deploy.

Việc làm ngay là ghi lại đúng phiên bản cũ, `...-2026-05-01`, vào cấu hình.

Về sau luôn ghi phiên bản cụ thể, coi việc lên model là một PR có chạy đủ tập vàng, và đặt cảnh báo khi `gen_ai.response.model` khác với giá trị mong đợi.
::::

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
