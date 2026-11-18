---
title: "Regex engine trong Java: backtracking, possessive quantifier và catastrophic backtracking"
description: "Engine regex của Java chạy thế nào (từng ký tự, trái sang phải, backtracking), vì sao car|carpet không khớp carpet, greedy, lazy, possessive và atomic group, engine backtracking khác engine thời gian tuyến tính RE2 ra sao, và số đo catastrophic backtracking thật trên JDK 21: ví dụ nào trong sách đã lỗi thời, pattern nào vẫn nổ."
date: 2026-11-18
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [regex, backtracking, catastrophic-backtracking, possessive-quantifier, re2]
---

> Cụm bài **Regex**: [1. Cú pháp, Java API và bài tập validate](/posts/regex-cu-phap-va-bai-tap) · [2. Bài tập: cấu hình mạng, log sang CSV, lookbehind, dòng trùng](/posts/regex-bai-tap-log-lookbehind-dong-trung) · **3. Engine, backtracking và catastrophic backtracking** · [4. ReDoS trong Java: sự cố và phòng thủ](/posts/redos-trong-java-su-co-va-phong-thu)


Phần lớn thời gian, regex là thứ "viết xong là chạy". Rồi một ngày, một request với ô "họ tên" dài 40 ký tự làm một thread ăn 100% CPU suốt nhiều giây; vài chục request như thế làm thread pool cạn và service không trả lời được nữa. Không có exception, không có log lỗi, chỉ có CPU đầy. Đó là **ReDoS** (Regular expression Denial of Service), và nguyên nhân nằm ở cách engine regex của Java (cũng như JavaScript, Python, PCRE) chạy: **backtracking**.

Bài này mở engine ra xem: nó đọc pattern và input thế nào, vì sao `car|carpet` không khớp "carpet", greedy, lazy và possessive khác nhau ở đâu, và vì sao có pattern chạy theo thời gian hàm mũ, kèm số đo thật: ví dụ nào trong sách đã lỗi thời trên Java hiện đại, pattern nào vẫn nổ. Sự cố ReDoS thật và cách phòng thủ trong Java (timeout tự làm, giới hạn input, RE2/J) ở [bài 4](/posts/redos-trong-java-su-co-va-phong-thu). Các con số trong bài đo trên JDK 21 (máy Apple Silicon, `java File.java`, vòng lặp đo thô chứ không phải JMH), nên hãy xem chúng như độ lớn, không phải benchmark chính xác. Cú pháp và Java API ở [bài 1](/posts/regex-cu-phap-va-bai-tap).

## 1. Engine backtracking chạy thế nào

### 1.1. Từng ký tự, từ trái sang phải

`java.util.regex` là engine kiểu **backtracking** (sách vở hay gọi là "NFA engine", dù đúng hơn là một trình duyệt cây lựa chọn theo chiều sâu). Cách nó chạy:

1. Thử bắt đầu match ở vị trí 0 của input. Đi lần lượt từng phần tử của pattern, so với từng ký tự của input, từ trái sang phải.
2. Gặp chỗ có lựa chọn (một nhánh `|`, một quantifier có thể lấy thêm hay bớt một ký tự), engine chọn phương án đầu tiên và **ghi nhớ** các phương án còn lại.
3. Nếu đi tiếp thì thất bại, engine **quay lại** (backtrack) điểm lựa chọn gần nhất và thử phương án kế tiếp.
4. Hết mọi phương án ở vị trí bắt đầu này mà vẫn thất bại, engine dời điểm bắt đầu sang vị trí 1, rồi 2, ... (đó là việc `find()` làm).
5. Phương án **đầu tiên** đi được đến cuối pattern là match. Engine không tìm match "tốt nhất" hay "dài nhất".

Bước 5 giải thích ví dụ `car|carpet` của slide. Tìm mọi match trong "carpet and car":

```java
Pattern.compile("car|carpet").matcher("carpet and car").results().map(MatchResult::group).toList();
// [car, car]
Pattern.compile("\\b(?:car|carpet)\\b").matcher("carpet and car").results().map(MatchResult::group).toList();
// [carpet, car]
```

Ở vị trí 0, nhánh `car` thử trước và thành công, nên match là "car", dù "carpet" dài hơn và cũng khớp. Đây là quy tắc **leftmost, first alternative wins** của engine backtracking. Engine kiểu POSIX (`grep`, `awk`) thì theo quy tắc **leftmost-longest** và sẽ trả "carpet". Có hai cách sửa trong Java: đặt nhánh dài lên trước (`carpet|car`), hoặc thêm `\b` ở hai đầu như slide. Với `\b`, nhánh `car` khớp ba ký tự rồi gặp `\b` giữa "r" và "p" (cả hai đều là `\w`) nên thất bại; engine backtrack sang nhánh `carpet`.

:::pitfall[Alternation trong Java chọn nhánh đầu tiên khớp, không chọn nhánh dài nhất]{level=mid}
Với `car|carpet` trên "carpet", Java (và JavaScript, PCRE, Python) trả "car". Hậu quả hay gặp: `(\d+|\d+\.\d+)` trên "3.14" chỉ lấy "3"; parse đơn vị bằng `(m|mm|cm)` thì "mm" thành "m". Đặt nhánh dài hoặc cụ thể lên trước, hoặc neo bằng `\b`, `$`, hay một lookahead để nhánh ngắn thất bại khi chưa hết token.
:::

### 1.2. Backtracking qua một ví dụ

Pattern `\bapple(?:past(?:ry|e)|pie)\b`, input "Twenty popular recipes to make applepaste" và "Popular applepie recipe". Bỏ qua các vị trí bắt đầu thất bại ngay ở `\ba` (đa số vị trí thất bại ở ký tự đầu nên rất rẻ). Với "applepaste":

| Bước | Phần pattern | Input còn lại | Kết quả |
|---|---|---|---|
| 1 | `\b` rồi `apple` | applepaste | khớp 5 ký tự |
| 2 | nhánh 1: `past` | paste | khớp "past" |
| 3 | nhánh con 1: `ry` | e | "e" khác "r", thất bại, quay lại điểm chọn gần nhất |
| 4 | nhánh con 2: `e` | e | khớp |
| 5 | `\b` | (hết dòng) | khớp, match là "applepaste" |

Với "applepie": `apple` khớp, nhánh 1 `past` thất bại ngay ở "i" so với "a", engine quay lại và thử nhánh 2 `pie`, khớp, rồi `\b` khớp. Kết quả `[applepaste, applepie]`.

```mermaid
flowchart LR
  S[apple] --> P[past]
  S --> Q[pie]
  P --> R[ry]
  P --> E[e]
  R -->|thất bại, quay lại| E
  E --> B[ranh giới từ]
  Q --> B
```

Mỗi lần quay lại, engine phải nhớ "đã ở vị trí nào của input, đang ở nhánh nào". Java giữ phần lớn thông tin này trên **call stack** (engine là các node gọi đệ quy lẫn nhau), và đó là lý do một số pattern có thể làm `StackOverflowError` ([bài 4](/posts/redos-trong-java-su-co-va-phong-thu)).

### 1.3. Greedy, lazy, possessive và atomic group

Ba loại quantifier khác nhau ở thứ tự thử phương án và ở việc có cho quay lại hay không:

| Loại | Cú pháp | Cách chạy | `<.+>` trên `<b>bold</b>` |
|---|---|---|---|
| Greedy | `*`, `+`, `?`, `{n,m}` | lấy nhiều nhất có thể, thất bại thì nhả dần từng ký tự | một match: `<b>bold</b>` |
| Lazy | `*?`, `+?`, `??` | lấy ít nhất có thể, thất bại thì lấy thêm từng ký tự | `<b>`, `</b>` |
| Possessive | `*+`, `++`, `?+` | lấy nhiều nhất có thể và **không bao giờ nhả** | |

Với greedy `<.+>`, `.+` nuốt đến hết chuỗi, rồi `>` thất bại, engine nhả từng ký tự cho đến khi gặp `>` cuối cùng. Lazy `<.+?>` làm ngược lại: lấy một ký tự, thử `>`, chưa được thì lấy thêm. Cả hai đều có thể backtrack nhiều. Cách tốt hơn cả hai là nói đúng điều mình muốn: `<[^>]+>` (mọi ký tự trừ `>`), không có chỗ nào để quay lại.

Possessive và **atomic group** `(?>...)` là công cụ chống backtracking: một khi phần đó đã khớp xong, engine vứt mọi điểm lựa chọn bên trong nó. `X*+` tương đương `(?>X*)`.

```java
Pattern.matches("a+a",  "aaa");   // true:  a+ nhả lại một "a" cho a cuối
Pattern.matches("a++a", "aaa");   // false: a++ nuốt cả ba và không nhả
Pattern.matches("\".*+\"", "\"abc\"");      // false: .*+ nuốt luôn dấu " đóng
Pattern.matches("\"[^\"]*+\"", "\"abc\"");  // true
```

:::tradeoff[Greedy, lazy hay possessive]{level=senior}
- **Greedy** là mặc định và đúng cho đa số trường hợp; nó rẻ khi phần phía sau pattern ít khi thất bại.
- **Lazy** hợp khi muốn dừng ở dấu phân cách **đầu tiên** (`".*?"`), nhưng nó không phải phép chữa backtracking: trên input không có dấu đóng, lazy vẫn thử mọi độ dài.
- **Possessive và atomic group** cắt hẳn backtracking nên an toàn về hiệu năng, nhưng **đổi nghĩa** pattern khi phần sau cần lấy lại ký tự (`".*+"` không bao giờ khớp). Chỉ dùng khi phần được bảo vệ và phần đứng sau không thể chia nhau cùng một ký tự, ví dụ `[^"]*+"` hay `\d++\b`.
- Thứ tự ưu tiên của mình: lớp ký tự phủ định trước, possessive khi đã chắc ranh giới, lazy cho trường hợp còn lại.
:::

## 2. Hai họ engine: backtracking và automaton

Có một cách chạy regex khác hẳn: biến pattern thành một **automaton** (Thompson NFA, DFA lười) rồi đi qua input **một lần duy nhất**, theo dõi cùng lúc mọi trạng thái có thể. Thời gian chạy là O(độ dài pattern × độ dài input), không bao giờ nổ theo hàm mũ. Đại diện: RE2 (C++, của Google), RE2/J (bản Java), package `regexp` của Go, crate `regex` của Rust, và chế độ mặc định của `grep`.

Cái giá: các tính năng cần "nhớ quá khứ" hoặc "nhìn trước" không biểu diễn được bằng automaton thuần, nên bị bỏ: **backreference** (`\1`), **lookahead và lookbehind**, possessive và atomic group (cũng không cần đến). Một số engine bù lại phần nào, ví dụ Rust có lookaround giới hạn ở `\b` và anchor.

:::tradeoff[Engine backtracking (java.util.regex) hay engine thời gian tuyến tính (RE2/J)]{level=senior}
- **java.util.regex**: có sẵn trong JDK, đủ tính năng (backreference, lookaround, possessive), nhanh với pattern đơn giản. Đổi lại thời gian xấu nhất có thể là hàm mũ, và không có timeout.
- **RE2/J** (`com.google.re2j`, API gần giống `Pattern`/`Matcher`): bảo đảm thời gian tuyến tính, nên an toàn khi **pattern hoặc input do bên ngoài cung cấp**. Đổi lại thiếu backreference và lookaround, thêm một dependency, và với pattern thường thì có thể chậm hơn engine của JDK.
- Chọn: pattern do team viết và review, input có giới hạn độ dài thì dùng JDK. Cho người dùng tự nhập regex (tìm kiếm nâng cao, rule cảnh báo, filter trong admin), hoặc xử lý input lớn không tin cậy, thì dùng RE2/J.
:::

## 3. Catastrophic backtracking

### 3.1. Vì sao có pattern chạy theo hàm mũ

Xét `^(a+)+$` trên chuỗi `aaaa...a!` (n chữ a rồi một dấu chấm than). Pattern không thể khớp vì có `!`. Để kết luận thất bại, engine backtracking phải thử **mọi cách chia** n chữ a thành các nhóm `a+` liên tiếp: `(aaaa)`, `(aaa)(a)`, `(aa)(aa)`, `(a)(a)(a)(a)`... Số cách chia là 2^(n-1). Mỗi chữ a thêm vào nhân đôi công việc.

Dấu hiệu nhận biết: có **hai cách khác nhau** để cùng một đoạn input khớp cùng một phần pattern. Ba dạng hay gặp:

- **Quantifier lồng nhau** mà phần trong và phần ngoài cùng khớp được một ký tự: `(a+)+`, `(\w*)*`, `(\w+\s?)*`.
- **Alternation chồng lấn**: `(a|aa)+`, `(\d+|\w+)*` (`\w` bao gồm `\d`).
- **Các phần liền kề chồng lấn** kèm một điểm thất bại ở cuối: `.*.*=.*`, `\s+$` dùng với `find()`. Dạng này không ra hàm mũ mà ra đa thức (n², n³), nhưng với input vài chục KB thì cũng đủ treo.

### 3.2. Đo trên JDK 21: một bất ngờ

Mình chạy các pattern kinh điển trong sách và bài blog về ReDoS trên JDK 21, input `"a".repeat(n) + "!"`:

| Pattern | n = 20 | n = 26 | n = 30 |
|---|---|---|---|
| `(a+)+b` | 0 ms | 0 ms | 0 ms |
| `^(\w*)*$` (ví dụ của slide) | 0 ms | 0 ms | 0 ms |
| `(a\|aa)+b` | 0 ms | 0 ms | 0 ms |
| `^(\w+\s?)*$` | 0 ms | 0 ms | 0 ms |

Tất cả gần như tức thì. Lý do: các JDK hiện đại (theo mình biết là từ JDK 9) có cơ chế **ghi nhớ** (memoization) cho vòng lặp của group với `*` và `+`: khi đã biết "bắt đầu vòng lặp ở vị trí i thì thất bại", engine không thử lại lần nữa. Nhờ vậy nhiều ví dụ trong sách không còn tái hiện được trên Java hiện đại.

Nhưng cơ chế này chỉ phủ một số dạng. Các pattern sau vẫn nổ trên JDK 21:

| Pattern | n = 20 | n = 24 | n = 26 | n = 28 | n = 30 |
|---|---|---|---|---|---|
| `^(a+){2,30}$` (lặp có giới hạn) | 9 ms | 152 ms | 622 ms | 2,4 s | 9,7 s |
| `^(a+)+\1$` (có backreference) | 12 ms | 173 ms | 692 ms | 2,8 s | 11,4 s |
| `((a+)+)+$` (lồng ba tầng) | 44 ms | 745 ms | 3,1 s | | |
| `^([a-zA-Z0-9]+[._-]?){1,20}@[a-z]+\.com$` | 18 ms | 258 ms | 1,0 s | 4,1 s | 15,7 s |
| `^(\w+\s?){1,20}$` | 16 ms | 219 ms | 869 ms | 3,4 s | 13,2 s |

Cứ thêm hai ký tự, thời gian nhân khoảng bốn: đúng dáng 2^n. Hai dòng cuối là pattern "trông bình thường" của một form đăng ký: chỉ vì người viết thêm giới hạn `{1,20}` "cho an toàn" mà pattern ra khỏi vùng được memoization bảo vệ.

Dạng đa thức thì memoization không giúp gì (input là n ký tự `x`, hoặc n khoảng trắng rồi `x`, dùng `find()`):

| Pattern | n = 1.000 | n = 5.000 | n = 20.000 |
|---|---|---|---|
| `.*.*=.*` | 0,5–0,7 s | 50–87 s | (bỏ, quá lâu) |
| `\s+$` | 6 ms | 76 ms | 630 ms |

:::til[Trên JDK hiện đại, nhiều ví dụ ReDoS kinh điển không còn chậm]{level=senior}
`java.util.regex` trên các JDK hiện đại (đo trên JDK 21) ghi nhớ các vị trí đã thất bại của vòng lặp group `*`/`+`, nên `(a+)+b` hay `^(\w*)*$` (ví dụ "avoid exponential" của slide) chạy tức thì trên JDK 21. Nhưng lặp có giới hạn `{n,m}`, backreference, lồng ba tầng và các pattern đa thức kiểu `.*.*=.*` vẫn nổ. Đừng kết luận "pattern an toàn" chỉ vì test với `(a+)+` thấy nhanh; hãy đo đúng pattern của mình với input xấu nhất, hoặc phân tích bằng công cụ.
:::

:::pitfall[Thêm giới hạn `{1,20}` "cho an toàn" có thể biến pattern thành ReDoS]{level=senior}
`^(\w+\s?)*$` chạy tức thì trên JDK 21 nhờ memoization, còn `^(\w+\s?){1,20}$`, nhìn có vẻ chặt hơn, mất 13 giây với 30 chữ `a` và một `!`. Lặp có giới hạn của một group không được ghi nhớ như `*`/`+`. Cách sửa không phải đổi quantifier mà là **bỏ sự mơ hồ**: `^\w+(?:\s\w+){0,19}$`, mỗi từ bắt buộc có một khoảng trắng ngăn cách, nên mỗi chuỗi chỉ có đúng một cách chia. Bản sửa chạy 0 ms ở mọi n. Lưu ý nó cũng đổi nghĩa một chút: bản cũ chấp nhận khoảng trắng ở cuối, bản mới thì không, nên cần test lại.
:::

## Bài tập

### Bài 1: Sửa ba pattern dễ tổn thương

Đề: ba pattern dưới đây đang chạy trong một service. Với mỗi pattern, chỉ ra input xấu, giải thích vì sao chậm, và viết bản sửa giữ đúng ý nghĩa.

1. Validate email nội bộ: `^([a-zA-Z0-9]+[._-]?){1,20}@[a-z]+\.com$`
2. Phát hiện khoảng trắng thừa ở cuối comment, dùng `find()`: `\s+$`
3. Lọc dòng cấu hình có dạng `key=value`, dùng `find()`: `.*.*=.*`

Lời giải (đã đo trên JDK 21):

1. Input xấu: 30 chữ `a` rồi `!`. Group `[a-zA-Z0-9]+[._-]?` có phần dấu chấm tuỳ chọn, nên một dãy chữ cái liền nhau chia được thành nhiều lần lặp theo vô số cách; lặp có giới hạn `{1,20}` lại không được memoization bảo vệ. Đo được 15,7 s. Bản sửa `^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*@[a-z]+\.com$` bắt buộc dấu phân cách giữa hai khúc chữ, nên chỉ còn một cách chia: 0 ms. Bản sửa vẫn nhận `john.doe@acme.com`, `a-b_c@x.com`, và từ chối thêm `a..b@x.com`, `.a@x.com`, chặt hơn bản cũ một cách hợp lý. Nếu cần giới hạn 20 khúc, kiểm tra độ dài chuỗi riêng.
2. Input xấu: 20.000 khoảng trắng rồi một chữ `x`. Từ mỗi vị trí khoảng trắng, `\s+` nuốt hết dãy rồi `$` thất bại: tổng O(n²), đo được 630 ms. Sửa: `(?<!\s)\s+$` chỉ cho phép bắt đầu ở khoảng trắng đầu tiên của một dãy (0 ms), hoặc bỏ hẳn regex: `!s.equals(s.stripTrailing())`.
3. Input xấu: một dòng 5.000 ký tự không có dấu `=`. Ba `.*` chia nhau cùng đoạn input ở mọi vị trí bắt đầu: O(n³), đo được 87 s. Sửa: `^[^=]*=.*`, hoặc đơn giản `line.indexOf('=') >= 0`.

## Câu hỏi phỏng vấn

### Mid

:::interview[Greedy, lazy và possessive quantifier khác nhau thế nào?]{level=mid}
Greedy (`*`) lấy nhiều nhất có thể rồi nhả dần khi phần sau thất bại. Lazy (`*?`) lấy ít nhất rồi lấy thêm dần. Possessive (`*+`) lấy nhiều nhất và không bao giờ nhả. Greedy và lazy cho cùng tập match có thể có nhưng khác thứ tự thử, nên khác match được chọn (`<.+>` so với `<.+?>`). Possessive có thể đổi kết quả (`".*+"` không bao giờ khớp) nhưng cắt hẳn backtracking.
:::

:::interview[Vì sao `car|carpet` trên "carpet" trả về "car"?]{level=mid}
Engine backtracking của Java thử các nhánh theo thứ tự và nhận nhánh đầu tiên dẫn tới match thành công; nó không tìm match dài nhất. Engine POSIX theo quy tắc leftmost-longest thì trả "carpet". Sửa: đặt nhánh dài trước (`carpet|car`) hoặc neo bằng `\b(?:car|carpet)\b`.
:::

:::interview[Catastrophic backtracking là gì? Nhận ra một pattern nguy hiểm thế nào?]{level=mid}
Là khi số đường engine phải thử tăng theo hàm mũ (hoặc đa thức bậc cao) theo độ dài input, thường xảy ra khi match thất bại ở cuối. Dấu hiệu: một đoạn input khớp được cùng một phần pattern theo nhiều cách: quantifier lồng nhau (`(a+)+`, `(\w+\s?)*`), alternation chồng lấn (`(a|aa)+`, `(\d+|\w+)*`), hoặc các `.*` liền nhau (`.*.*=.*`). Sửa bằng cách bỏ sự mơ hồ: lớp ký tự phủ định, dấu phân cách bắt buộc, possessive hoặc atomic group.
:::

:::interview[Atomic group `(?>...)` dùng để làm gì?]{level=mid}
Khi group atomic đã khớp xong, engine vứt mọi điểm lựa chọn bên trong nó; nếu phần sau thất bại, engine không quay vào trong group để thử cách khác. Nó dùng để chặn backtracking vô ích, và `X*+` chính là `(?>X*)`. Đổi lại, nó có thể làm pattern không khớp nữa nếu phần sau cần lấy lại ký tự từ group, nên chỉ dùng khi ranh giới đã rõ.
:::

### Senior

:::interview[RE2 khác `java.util.regex` ở đâu? Khi nào bạn chọn RE2/J?]{level=senior}
RE2 dựng automaton và đi qua input một lần, nên thời gian luôn tuyến tính theo độ dài input, không thể bị ReDoS. Đổi lại nó không hỗ trợ backreference và lookaround. Mình chọn RE2/J khi pattern hoặc input đến từ bên ngoài: người dùng tự nhập regex để tìm kiếm hay đặt rule, WAF, xử lý dữ liệu import không tin cậy. Pattern nội bộ đã review, input giới hạn độ dài thì engine của JDK là đủ.
:::

:::interview[Ví dụ ReDoS trong sách như `(a+)+b` chạy rất nhanh trên JDK 21 của bạn. Vậy Java đã miễn nhiễm ReDoS chưa?]{level=senior}
Chưa. Các JDK hiện đại ghi nhớ các vị trí thất bại của vòng lặp group `*`/`+`, nên các ví dụ kinh điển không tái hiện được. Nhưng lặp có giới hạn (`(X+\s?){1,20}`), backreference, quantifier lồng ba tầng vẫn là hàm mũ, và pattern đa thức như `.*.*=.*` hay `\s+$` với `find()` vẫn chậm theo bậc hai, bậc ba. Mình đo được 13 giây cho `^(\w+\s?){1,20}$` với 30 ký tự. Phải test đúng pattern của mình với input xấu, hoặc dùng SonarQube hay CodeQL để phát hiện.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| backtracking | /ˈbækˌtrækɪŋ/ | quay lui | "A backtracking engine tries one path at a time and goes back when it fails." |
| catastrophic backtracking | /ˌkætəˈstrɒfɪk ˈbækˌtrækɪŋ/ | quay lui bùng nổ | "Nested quantifiers caused catastrophic backtracking on a 30-character input." |
| possessive quantifier | /pəˈzesɪv ˈkwɒntɪfaɪər/ | quantifier không nhả lại | "A possessive quantifier never gives characters back." |
| atomic group | /əˈtɒmɪk ɡruːp/ | nhóm nguyên tử | "An atomic group discards its backtracking positions once it has matched." |
| memoization | /ˌmeməʊaɪˈzeɪʃn/ | ghi nhớ kết quả đã tính | "Modern JDKs memoize failed loop positions for star and plus." |
| linear time | /ˈlɪniər taɪm/ | thời gian tuyến tính | "RE2 guarantees linear time in the size of the input." |
| ambiguity | /ˌæmbɪˈɡjuːəti/ | sự mơ hồ (nhiều cách khớp) | "The fix removes the ambiguity, so each input has exactly one way to match." |
| leftmost-longest | /ˈleftməʊst ˈlɒŋɡɪst/ | quy tắc chọn match dài nhất của POSIX | "POSIX engines use leftmost-longest, Java uses the first alternative that works." |
| polynomial | /ˌpɒliˈnəʊmiəl/ | đa thức | "Three adjacent dot-stars make the cost polynomial, roughly cubic." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*