# Bài học "Học từ số 0"

Lộ trình `/roadmap/` đưa một người chưa viết được vòng `for` tới chỗ tự làm được một API, đưa nó lên mạng, hiểu vì sao nó chạy, rồi tự tin đi phỏng vấn. Phỏng vấn là chặng cuối, không phải mục đích của từng bài.

- Thứ tự chặng và bài: `src/data/learn.ts`. Slug giống nhau ở hai ngôn ngữ.
- Nội dung: `vi/<slug>.md` và `en/<slug>.md`, cùng số mục, cùng số khối code.
- Kiểm tra: `node scripts/learn/check.mjs [slug …]`. Script chạy thật mọi khối `java run`, so kết quả, và ghi dữ liệu cho khối "Chạy từng dòng". Chưa xanh thì chưa xong.

## Người đọc

Người đọc chỉ biết những gì các bài **trước đó** đã dạy. Dùng một từ hay cú pháp chưa dạy thì phải giải thích ngay bằng một câu, hoặc đổi ví dụ. Đây là lỗi nặng nhất, nặng hơn cả viết dài.

## Khuôn một bài

```md
---
title: Vòng lặp for
goal: Cho máy lặp lại một việc đúng số lần bạn muốn.
minutes: 12
---

Mở bài 2–4 câu: một việc cụ thể đang khó làm nếu thiếu kiến thức này. Không định nghĩa ở đây.

## <đặt tên theo việc của bài>
## <…>
## Tự làm
## Tự kiểm tra
## Khi phỏng vấn hỏi
```

Giọng viết và thứ tự: [docs/writing-voice.md](../../../docs/writing-voice.md). Hai bài mẫu: `chuong-trinh-dau-tien`, `transaction`.

Phần trên ba mục cuối có từ hai tới năm mục, tên và thứ tự theo chính bài đó. Dù kể theo thứ tự nào, đọc xong người học phải có đủ: định nghĩa bằng lời thường, một chương trình nhỏ chạy được kèm kết quả, máy làm gì ở bên trong và vì sao, và một hai lỗi người mới gặp thật kèm câu máy báo. Bài nói về biến, vòng lặp, hàm, object, tham chiếu thì có khối `trace`. Lỗi hay gặp nên đứng ngay chỗ người học sẽ vấp, không gom xuống cuối.

- **Tự làm** (Your turn): một hai câu dẫn. Site tự gắn bài có máy chấm (trường `exercise` / `sql` trong `learn.ts`) vào cuối mục này. Bài làm trên máy của mình thì viết các bước đánh số và cách tự biết là đã đúng.
- **Tự kiểm tra** (Check yourself): đúng 3 khối `::::deep[Câu hỏi]` … `::::`, câu trả lời 1–3 câu. Hỏi "vì sao" và "chuyện gì xảy ra nếu", không hỏi thuộc lòng.
- **Khi phỏng vấn hỏi** (When an interviewer asks): đúng một khối `:::interview[Câu hỏi]{level=junior}`, dòng đầu in đậm là câu trả lời, thêm 2–3 câu vì sao. Bài thuần thao tác (cài máy) được bỏ mục này.

Mỗi mục trước ba mục cuối mở bằng một câu ý chính in đậm (xem "Dáng một mục" trong writing-voice). `check.mjs` báo lỗi khi thiếu câu này, khi có đoạn dài quá, hoặc khi bài dùng lại bộ đề mục cũ. Sổ ôn (`kind: sheet`) được miễn.

Bài dự án cuối chặng dùng khuôn: mở bài, phần kể thứ sẽ làm ra, cách chia việc (tự đặt tên), các bước, `## Tự kiểm tra`, `## Làm thêm`.

**Sổ ôn** (`kind: sheet`) đứng cuối mỗi chặng 1–6: bảng "Mỗi thứ một câu" có link về từng bài, một đoạn code dùng gần hết những gì đã học, bảng "Dễ nhầm", 6 câu "Tự hỏi mình", và "Đi tiếp khi nào". Sổ ôn không dạy điều gì mới.

## Độ dài

Bản vi: tối đa 1000 chữ không tính code, ngắn hơn được thì ngắn hơn. Một bài một ý. Dài hơn thì tách bài hoặc xoá, không gập lại để giấu.

## Khối code

| Viết | Nghĩa |
| --- | --- |
| ` ```java run ` rồi khối ` ```output ` ngay sau | Chương trình đầy đủ, script chạy thật, kết quả phải khớp từng dòng. |
| ` ```java trace ` rồi ` ```output ` | Như `run`, thêm khung "Chạy từng dòng" trên trang. Tối đa 40 bước, 1–2 khối mỗi bài. |
| `stdin="Lan\n20"` sau `run` / `trace` | Dữ liệu người dùng gõ vào. |
| ` ```java fails ` rồi ` ```output ` | Code cố ý sai: phải không biên dịch được hoặc ném lỗi. Mỗi dòng của `output` phải có trong thông báo thật. |
| ` ```java ` | Đoạn trích, không chạy một mình được (Spring, một phần của class). Hạn chế ở chặng 1–2. |
| ` ```sql run ` rồi ` ```output ` | Script chạy thật trên PGlite (PostgreSQL bản WASM). Mỗi bài có một database mới, đã nạp `so-chi-tieu.sql`; các khối trong bài chạy nối tiếp nhau trên database đó. Mỗi câu lệnh kết thúc bằng `;` ở cuối dòng. |
| ` ```output ` của `sql run` | Giống `psql` in ra: `SELECT` là bảng chữ (tên cột, gạch, các dòng, bỏ `(n rows)`), câu khác là lời báo như `INSERT 0 1`. Sau một bảng là một dòng trống. Thứ tự dòng có so, nên ghi `ORDER BY` khi cần. |
| ` ```sql fails ` rồi ` ```output ` | Câu phải bị từ chối. Mỗi dòng của `output` phải có trong thông báo thật (`ERROR:`, `DETAIL:`, `HINT:`). |
| ` ```sql `, ` ```bash `, ` ```yaml `, ` ```json `, ` ```text ` | Như thường, `check.mjs` không chạy. |
| `file="…"` sau tên ngôn ngữ | Đường dẫn của file trong dự án của người học. Code chặng 5–6 lấy từ `projects/expense-tracker`, dò lại bằng `project-check.mjs`. |
| `same="Main.java"` | Bài Git: đoạn này phải nằm y nguyên trong file do Git ghi ra. |
| `bash skip`, `bash fails`, `bash quiet` | Bài Git, đọc bởi `git-check.mjs`: không chạy được trong máy thử, phải báo lỗi, hoặc không cần so kết quả. |

Chặng 1: viết `void main()` và `IO.println`, `IO.readln` (Java 25, không cần `public static void main`). Bài "Cài máy" giới thiệu dạng `public static void main(String[] args)` vì code cũ và Spring Boot còn dùng. Từ chặng 5 dùng dạng đầy đủ.

Tên biến, tên hàm tiếng Anh, chữ in ra màn hình theo ngôn ngữ của bài. Khoảng thụt 4 dấu cách.

## Câu chữ

- Xưng "bạn". Một ý một câu, câu dưới 25 chữ. Viết như đang ngồi cạnh giải thích cho một người bạn.
- Thuật ngữ: lần đầu ghi nghĩa tiếng Việt kèm từ tiếng Anh, sau đó dùng một tên duy nhất.
- Không: "hãy cùng", "trong bài này chúng ta sẽ", "vô cùng", "mạnh mẽ", "đơn giản chỉ cần", "không chỉ… mà còn", dấu gạch ngang dài nối ý, dấu chấm than, emoji, câu hỏi tu từ ở tiêu đề.
- Đừng nói một việc "dễ" hay "hiển nhiên". Người đang kẹt đọc câu đó sẽ nản.
- Không dịch gượng. Bản en viết như người bản ngữ viết, không dịch từng chữ từ bản vi.
- Ví dụ lấy từ đời thường ở Việt Nam và từ dự án xuyên suốt **Sổ chi tiêu** (ghi khoản chi, nhóm chi, tổng tháng).
- Tự viết mọi ví dụ và cách giải thích. Không chép, không phỏng theo sát tài liệu hay khoá học của người khác.
- Link trong bài là link đầy đủ `https://steelreed.com/...`.

## Phiên bản

Chỉ dùng các phiên bản và API ở `docs/learn-versions.md`. Có gì chưa chắc thì tra tài liệu chính thức, đừng viết theo trí nhớ.
