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

Ai đó trong team sửa prompt của bot hỗ trợ cho "thân thiện hơn". Đọc thử năm câu thấy ổn, 312 unit test đều xanh, merge. Một tuần sau mới có người để ý: 18% câu trả lời về hoàn tiền nói khách có 30 ngày, trong khi chính sách là 14.

Các test kia không sai. Chúng giả lập model, nên chỉ kiểm được phần code quanh nó: gọi đúng chưa, lỗi thì xử lý ra sao. Còn câu chữ model viết ra thì chưa ai kiểm.

## Hai trăm câu hỏi có đáp án

Cùng một prompt, chạy hai lần ra hai câu khác nhau, nên `assertEquals` không dùng được. Đổi lại, có thể cho bot làm một bài thi: lấy khoảng 200 câu khách từng hỏi, mỗi câu kèm đáp án hoặc tiêu chí, rồi đếm xem đúng bao nhiêu. Người ta gọi đó là tập vàng (golden set).

Câu hỏi lấy từ log thật và từ những lần bot trả lời sai. Chia theo nhóm, ví dụ hoàn tiền, giao hàng, câu gõ không dấu, vì con số chung hay che mất một nhóm đang tệ đi. Đáp án phải có người đọc và duyệt. Lấy luôn câu trả lời hiện tại làm đáp án thì nhanh, nhưng bot đang sai chỗ nào là bạn công nhận luôn chỗ đó. Cũng nên cất riêng vài chục câu, không nhìn tới lúc sửa prompt, để biết mình có đang luyện tủ không.

## Chấm bằng thứ rẻ trước

Nhiều lỗi chỉ cần code thường là bắt được. Câu trả lời về hoàn tiền phải có "14 ngày", JSON phải đúng schema, phải có link tới nguồn. Phần này gần như không tốn gì và không bao giờ chấm lệch.

So độ giống bằng embedding thì nên tránh khi quyết định đúng sai. "Bạn có 30 ngày để hoàn tiền" và "Bạn có 14 ngày để hoàn tiền" giống nhau gần như tuyệt đối, chỉ sai đúng chỗ quan trọng nhất.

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

Giám khảo này cũng có tật. Nó thích câu dài, thích giọng văn giống mình, và dễ dãi khi đề bài mơ hồ. Nên hỏi từng tiêu chí có hay không thay vì cho điểm từ 1 tới 10, và dùng model khác họ với model đang thi. Trước khi tin, để người chấm tay 50 tới 100 câu rồi xem hai bên khớp bao nhiêu. Dưới 80% thì sửa tiêu chí đã, chưa vội dùng.

## Đọc con số 95%

Bản mới đạt 95%, bản đang chạy 96%. Tệ đi chưa? Với 200 câu, chỉ riêng may rủi đã làm kết quả xê dịch khoảng 1,5 điểm mỗi chiều, nên chênh một điểm chưa nói lên gì. Nhóm chỉ có 25 câu thì sai thêm một câu đã mất 4 điểm. Gặp kết quả sát ngưỡng thì chạy lại hai ba lần, hoặc thêm câu hỏi cho nhóm đó, rồi mở danh sách câu trượt ra đọc.

Ngưỡng để chặn PR là bản đang chạy trên production, đừng đòi 100%, vì bản hiện tại cũng không đạt:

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

Tên model là một trong số đó. Vài provider có tên dạng `-latest`, hôm nay trỏ bản này, tháng sau trỏ bản khác. Hãy ghi rõ phiên bản trong cấu hình. Với Claude thì mỗi mã như `claude-sonnet-5-6` đã là một bản cố định. Lên bản mới là một PR, và phải qua bài thi này như mọi PR khác.

## Bài tập

### Bài 1: Bài test lúc nào cũng xanh

AI viết test "kiểm câu trả lời bám đúng sự thật bằng FactCheckingEvaluator". Bạn cố tình sửa prompt cho bot trả lời sai, test vẫn xanh 100%. Vì sao?

```java
String answer = support.prompt().user(c.question()).call().content();
var verdict = FactCheckingEvaluator.builder(ChatClient.builder(chatModel)).build()
        .evaluate(new EvaluationRequest(c.question(), List.of(new Document(answer)), answer));
assertThat(verdict.isPass()).isTrue();
```

::::deep[Lời giải Bài 1]
`FactCheckingEvaluator` hỏi model chấm rằng câu trả lời có được tài liệu đi kèm ủng hộ không. Nó không đọc câu hỏi. Test này đưa chính câu trả lời vào làm tài liệu, nên câu nào cũng tự ủng hộ mình. Ngoài ra model chấm lại chính là model đang thi.

Sửa: truyền chính sách vào, `new EvaluationRequest(c.question(), List.of(new Document(c.policyText())), answer)`, và dùng model khác họ để chấm.

Muốn chắc lần này nó chấm thật, thêm một câu trả lời sai cố định ("30 ngày") và kiểm rằng kết quả là `isPass() == false`. Bộ chấm cũng cần một lần đỏ rồi mới đáng tin.
::::

### Bài 2: Không ai đổi gì mà điểm tụt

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
