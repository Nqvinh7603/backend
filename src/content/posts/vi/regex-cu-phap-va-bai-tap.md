---
title: "Regex: cú pháp, Java API và các bài tập validate cơ bản"
description: "Regex cho backend Java: cú pháp cốt lõi (lớp ký tự, quantifier, anchor, group, lookaround, flag) kèm những chỗ slide hay viết sai, Pattern/Matcher, các bẫy của String.replaceAll/split, vì sao \"engine regex của Java không tốt\" là nhận định sai, và ba bài tập validate: tên file ảnh, số, email."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-advanced
tags: [regex, pattern-matcher, lookaround, named-groups, input-validation]
---

> Cụm bài **Regex**: **1. Cú pháp, Java API và bài tập validate** · [2. Bài tập: cấu hình mạng, log sang CSV, lookbehind, dòng trùng](/posts/regex-bai-tap-log-lookbehind-dong-trung) · [3. Engine, backtracking và catastrophic backtracking](/posts/regex-engine-backtracking-va-redos) · [4. ReDoS trong Java: sự cố và phòng thủ](/posts/redos-trong-java-su-co-va-phong-thu)

Backend đụng regex ở nhiều chỗ (`@Pattern`, tách field trong log, rule Nginx, `grep`); viết regex khớp ví dụ trước mặt thì dễ, viết regex **không khớp nhầm** và đọc lại được sau ba tháng mới khó. Bài này đi qua cú pháp cốt lõi, `Pattern`/`Matcher` cùng các method của `String` hay gây bug, rồi giải ba bài validate (tên file ảnh, số, email); mọi pattern đã chạy trên JDK 21. Bài tập lớn hơn ở [bài 2](/posts/regex-bai-tap-log-lookbehind-dong-trung), engine ở [bài 3](/posts/regex-engine-backtracking-va-redos), ReDoS và cách phòng ở [bài 4](/posts/redos-trong-java-su-co-va-phong-thu); kiến thức `String` ở [bài mảng và chuỗi](/posts/mang-va-chuoi-java).

:::summary
- Mỗi ngôn ngữ có một **flavor** regex riêng: thử trên regex101 với đúng flavor nơi regex sẽ chạy (Java 8 cho Java).
- `.` mặc định **không** khớp xuống dòng (cần `DOTALL`); `MULTILINE` chỉ đổi nghĩa của `^` và `$`.
- Bẫy số 1: validate bằng `find()` mà quên `^...$` thì `\d{6}` chấp nhận `"abc1234567"`. `matches()` tự neo cả chuỗi.
- `\w`, `\d` của Java mặc định chỉ ASCII: `\w+` cắt "Nguyễn". Dùng `\p{L}` hoặc cờ `(?U)`.
- `split` và `replaceAll` nhận **regex**: `split(".")` ra mảng rỗng, `"$5"` trong chuỗi thay thế ném exception. Dùng `Pattern.quote`, `Matcher.quoteReplacement`.
- Trade-off: `Pattern` thread-safe, để `static final` trên đường nóng; `String.matches` gọn nhưng compile lại mỗi lần (~500 ns so với ~240 ns).
- "Engine Java kém hơn JavaScript" là sai; điểm yếu thật của cả hai là backtracking.

**Hình dung:** cú pháp regex là một interface, engine của mỗi ngôn ngữ là một implementation: cùng chữ ký, khác chi tiết hành vi.
:::

**Sơ đồ tóm tắt:**

```mermaid
mindmap
  root((Regex trong Java))
    Flavor: thử regex101
    Cú pháp
      Lớp ký tự, quantifier
      Anchor, lookaround, group
    Java API
      Pattern static final
      matches tự neo, find thì không
      split nhận regex, dùng quote
      w và d chỉ ASCII
    Engine
      Backtracking, không timeout
```

::::sheet
### Regex và flavor
Regex là ngôn ngữ nhỏ mô tả **hình dạng** của chuỗi. Mỗi engine khác nhau ở chi tiết, gọi là **flavor**: thử trên regex101 đúng flavor sẽ chạy (Java 8 cho Java).

- Validate: mã đơn hàng, email có đúng dạng không.
- Tìm kiếm: dòng log có `ERROR` và mã `PAY-\d+`.
- Parse: tách timestamp, user id khỏi dòng log.
- Biến đổi: `2023-09-12` thành `12/09/2023`.

### Viên gạch cú pháp
Regex ghép từ: **lớp ký tự** (khớp một ký tự), **quantifier** (lặp), **anchor** và lookaround (khớp vị trí), **group** (gom và nhớ).

| Cú pháp | Ý nghĩa |
| --- | --- |
| `[a-z]`, `[^abc]` | Một ký tự trong tập, hoặc phủ định |
| `*`, `+`, `?`, `{1,3}` | Lặp; viết liền, không dấu cách |
| `^`, `$`, `\b` | Đầu, cuối, ranh giới từ |
| `(?<y>…)`, `(?:…)`, `(?=…)` | Named group, chỉ gom, lookahead |

### Hai bẫy cú pháp
Dấu chấm và `\w` không khớp nhiều thứ như ta nghĩ.

```java
Pattern.matches("a.b", "a\nb");     // false
Pattern.matches("(?s)a.b", "a\nb"); // true: DOTALL
// MULTILINE chỉ đổi nghĩa ^ và $
// "Nguyễn" với \w+ → "Nguy", "n": chỉ ASCII
// sửa: \p{L} hoặc cờ (?U)
```

### Pattern và Matcher
`Pattern` bất biến, **thread-safe**: để `static final`. `Matcher` giữ trạng thái nên tạo mới mỗi lần. Ba cách so khớp khác nhau ở phần input phải khớp.

| Method | `\d+` trên `"abc123"` | `\d+` trên `"123abc"` |
| --- | --- | --- |
| `matches()`: toàn bộ | false | false |
| `lookingAt()`: từ đầu | false | true |
| `find()`: bất kỳ đâu | true | true |

### Các method của String nhận regex
`split`, `replaceAll`, `matches` nhận **regex**, không phải text, và **compile lại mỗi lần gọi** (~500 ns so với ~240 ns của `Pattern` dựng sẵn).

```mermaid
flowchart TD
  A{"Chuỗi đến từ dữ liệu?"} -->|"Làm delimiter, pattern"| B["Pattern.quote(s)"]
  A -->|"Làm chuỗi thay thế"| C["Matcher.quoteReplacement(v)"]
  A -->|"Không cần regex"| D["String.replace: thay mọi chỗ"]
  E["Đường nóng"] --> F["private static final Pattern"]
```

### Ghi nhớ
- Validate bằng `find()` thì phải có `^...$`.
- `$` của Java còn khớp trước `\n` cuối; dùng `\z`.
- Engine Java không kém JavaScript; cả hai yếu ở backtracking.
- Email: kiểm tra lỏng rồi gửi email xác nhận.
### Điểm phỏng vấn
- `matches()`, `find()`, `lookingAt()` khác gì? → Toàn bộ, bất kỳ đâu, từ đầu input.
- `Pattern` có thread-safe không? → Có, để `static final`; `Matcher` thì không.
- `replaceAll` với dữ liệu người dùng ném lỗi? → `$n` là tham chiếu nhóm; dùng `quoteReplacement`.
### Lỗi thường gặp
- `"a.b.c".split(".")` trả mảng rỗng: phải `split("\\.")`.
- Viết `{1, 3}` có dấu cách: Java ném lỗi, JavaScript coi là chữ thường.
- Thử trên flavor JavaScript rồi copy sang Java.
::::

## 1. Regex là gì, và vì sao mỗi ngôn ngữ một kiểu

**Ý chính:** regex là một ngôn ngữ nhỏ mô tả **hình dạng** của chuỗi. Phần lõi giống nhau ở mọi nơi, nhưng mỗi engine khác nhau ở chi tiết, nên phải thử đúng biến thể sẽ chạy.

Đầu vào là chuỗi và pattern; đầu ra là các đoạn khớp (match) cùng các nhóm con bên trong. Bốn việc hay dùng: **validate** (mã đơn hàng, email có đúng dạng không), **tìm kiếm** (dòng log có `ERROR` và mã `PAY-\d+`), **parse** (tách timestamp, user id, voucher id khỏi dòng log), **biến đổi** (đổi `2023-09-12` thành `12/09/2023` trên cả file).

Java (`java.util.regex`), JavaScript, PCRE (PHP, Nginx), Python `re`, POSIX (`grep`, `sed`), RE2 (Go) khác nhau ở những chỗ như: có lookbehind không, `\w` có gồm chữ có dấu không, `$` có khớp trước `\n` cuối chuỗi không, có possessive quantifier không. Mỗi biến thể gọi là một **flavor**. Trên regex101, chọn flavor của nơi regex sẽ chạy.

## 2. Cú pháp cốt lõi

**Ý chính:** regex ghép từ vài viên gạch: lớp ký tự (khớp một ký tự), quantifier (lặp), anchor và lookaround (khớp một vị trí, không ăn ký tự), group (gom và nhớ), flag (đổi nghĩa vài ký hiệu).

### 2.1. Ký tự, escape và lớp ký tự

Ký tự thường khớp chính nó: `car` khớp "car". **Metacharacter** (ký tự có nghĩa đặc biệt) `. ^ $ * + ? ( ) [ ] { } | \` phải escape bằng `\` để khớp nghĩa đen: `\.` là dấu chấm.

**Lớp ký tự** `[...]` khớp **một** ký tự thuộc tập:

| Cú pháp | Ý nghĩa | Ví dụ khớp |
|---|---|---|
| `[abc]` | một trong a, b, c (như `a\|b\|c` nhưng gọn và nhanh hơn) | `b` |
| `[a-z]`, `[0-9]`, `[a-zA-Z0-9]` | một ký tự trong khoảng | `q`, `7` |
| `[^abc]` | một ký tự **không** thuộc tập (phủ định) | `x`, `1` |
| `[a-z.]` | trong lớp ký tự, `.` là dấu chấm thật, không cần escape | `.` |

Slide gọi `[abc]` là "optional item"; tên đúng là **character class**. `^` ở đầu pattern là anchor, ở đầu lớp ký tự là phủ định.

### 2.2. Shorthand class và dấu chấm

| Shorthand | Mặc định trong Java | Phủ định |
|---|---|---|
| `\d` | `[0-9]` | `\D` |
| `\w` | `[a-zA-Z_0-9]` | `\W` |
| `\s` | `[ \t\n\x0B\f\r]` | `\S` |
| `\h` | khoảng trắng ngang (space, tab, ...) | `\H` |
| `\R` | một xuống dòng bất kỳ: `\n`, `\r\n`, `\r`, ... | |
| `.` | mọi ký tự **trừ ký tự xuống dòng** | |

:::pitfall[Dấu chấm không khớp ký tự xuống dòng]{level=junior}
Slide khoá học (và nhiều tài liệu) ghi `.` là "mọi ký tự", nhưng mặc định nó **trừ** line terminator (`\n`, `\r`, ...): `a.b` không khớp `"a\nb"`. Bật cờ `DOTALL` (inline `(?s)`), hoặc dùng `[\s\S]` để chạy được ở mọi flavor. Đây là lý do regex parse log nhiều dòng (stack trace) chạy đúng dòng đầu rồi dừng.
:::

:::til[`\w` và `\d` trong Java mặc định chỉ là ASCII]{level=mid}
`\w` không khớp `é`, `\d` không khớp chữ số Ả Rập `٣`; với tiếng Việt, `\w+` cắt "Nguyễn" thành "Nguy" và "n". Bật `Pattern.UNICODE_CHARACTER_CLASS` (`(?U)`) để theo Unicode (chậm hơn chút), hoặc dùng `\p{L}` (mọi chữ cái Unicode) và `\p{M}` (dấu kết hợp, khi chuỗi chưa chuẩn hoá NFC).
:::

### 2.3. Quantifier

| Quantifier | Ý nghĩa |
|---|---|
| `*` | 0 lần trở lên |
| `+` | 1 lần trở lên |
| `?` | 0 hoặc 1 lần |
| `{n}` | đúng n lần |
| `{n,}` | ít nhất n lần |
| `{n,m}` | từ n đến m lần |

Quantifier áp lên phần tử **ngay trước** nó: `ab+` là a rồi nhiều b, `(ab)+` là nhiều cặp ab. Mặc định là **greedy** (ăn nhiều nhất rồi nhả dần); thêm `?` thành **lazy** (`*?`, `+?`), thêm `+` thành **possessive** (`*+`, `++`). Ba kiểu khác nhau thế nào bên trong engine là nội dung chính của [bài 3](/posts/regex-engine-backtracking-va-redos).

:::pitfall[`{n, m}` có dấu cách không phải là quantifier]{level=junior}
Slide viết `{n, m}` có dấu cách sau dấu phẩy. Java ném `PatternSyntaxException: Unclosed counted closure` với `a{1, 3}`. JavaScript thì im lặng coi `/a{1, 3}/` là chữ thường, chỉ khớp đúng chuỗi `a{1, 3}`: một bug âm thầm. Viết liền `{1,3}`.
:::

### 2.4. Anchor và word boundary

Anchor khớp một **vị trí**, không ăn ký tự nào:

- `^`: đầu chuỗi (đầu mỗi dòng khi bật `MULTILINE`).
- `$`: cuối chuỗi (cuối mỗi dòng khi bật `MULTILINE`). Không bật cờ, `$` của Java còn khớp ngay trước một `\n` cuối chuỗi; muốn đúng cuối chuỗi dùng `\z`.
- `\b`: ranh giới từ, một bên là `\w`, bên kia không. `\bcar\b` khớp "car" trong "my car" nhưng không khớp trong "carpet".

Thiếu anchor là lỗi validate phổ biến nhất: `\d{6}` dùng với `find()` "khớp" cả `"abc1234567xyz"`.

### 2.5. Group, alternation và backreference

- `(...)`: **capturing group**, gom một cụm để áp quantifier hay alternation, và nhớ đoạn khớp (`group(1)`).
- `(?<name>...)`: **named group**, lấy bằng `group("name")`; dễ đọc hơn hẳn khi có từ ba nhóm.
- `(?:...)`: **non-capturing group**, chỉ gom, không nhớ.
- `|`: **alternation**, khớp một trong các nhánh. Ưu tiên thấp nhất: `^cat|dog$` là `(^cat)|(dog$)`, không phải `^(cat|dog)$`.
- `\1`, `\k<name>`: **backreference**, khớp lại **đúng đoạn text** nhóm đã bắt. `\b(\w+) \1\b` tìm từ lặp như "is is".

### 2.6. Lookaround

Lookaround kiểm tra điều kiện tại một vị trí mà **không ăn ký tự**, nên phần được kiểm tra không nằm trong match:

| Cú pháp | Tên | Nghĩa |
|---|---|---|
| `X(?=Y)` | positive lookahead | X, nếu ngay sau là Y |
| `X(?!Y)` | negative lookahead | X, nếu ngay sau không phải Y |
| `(?<=Y)X` | positive lookbehind | X, nếu ngay trước là Y |
| `(?<!Y)X` | negative lookbehind | X, nếu ngay trước không phải Y |

Ví dụ: `\d+(?= VND)` trên "Bob added 2000 VND" khớp `2000`, không kèm " VND"; trên "$2000 fly" không khớp gì. Trong Java, lookbehind phải có độ dài tối đa xác định, và kiểu IF-THEN mà slide nhắc tới không tồn tại.

::::deep[Conditional IF-THEN và lookbehind không giới hạn trong Java]
Slide nhắc kiểu **IF điều kiện THEN biểu thức**: đó là conditional `(?(1)then|else)`, chỉ có ở PCRE, .NET, Python. Java ném `PatternSyntaxException: Unknown inline modifier`, JavaScript cũng không có. Trong Java, thay bằng alternation hoặc tách thành hai pattern.

:::pitfall[Lookbehind trong Java phải có độ dài tối đa rõ ràng, và có lúc sai mà không báo lỗi]{level=senior}
`(?<=(ab)+)c` bị từ chối khi compile ("Look-behind group does not have an obvious maximum length"). Nguy hiểm hơn: trên JDK 21, `(?<=passport\s*:\s*)\d+` (hai `*` trong lookbehind) **compile được nhưng không bao giờ khớp**, kể cả `"passport:123"`; còn `(?<=a\s*)b` (một `*`) lại chạy đúng. Đừng dựa vào hành vi này. Luôn giới hạn độ dài: `(?<=passport\s{0,5}:\s{0,5})\d+` khớp đúng `123`. Hoặc dùng capturing group thay lookbehind, chạy được ở mọi flavor.
:::
::::

### 2.7. Flag

| Flag (JS) | Java | Inline | Tác dụng |
|---|---|---|---|
| `i` | `CASE_INSENSITIVE` | `(?i)` | không phân biệt hoa thường |
| `m` | `MULTILINE` | `(?m)` | `^`, `$` khớp ở đầu và cuối **mỗi dòng** |
| `s` | `DOTALL` | `(?s)` | `.` khớp cả xuống dòng |
| `g` | (không có) | | trả về mọi match thay vì dừng ở match đầu |
| | `UNICODE_CHARACTER_CLASS` | `(?U)` | `\w`, `\d`, `\b` theo Unicode |
| | `COMMENTS` | `(?x)` | bỏ qua khoảng trắng, cho phép `#` comment trong pattern |

::::deep[Cờ `g` của JavaScript và nhầm lẫn MULTILINE với DOTALL]
:::pitfall[Java không có cờ `g`, còn `m` không làm dấu chấm khớp xuống dòng]{level=mid}
Cờ `g` là khái niệm của JavaScript và regex101. Trong Java, lấy mọi match là gọi `matcher.find()` trong vòng lặp hoặc `matcher.results()`; `replaceAll` vốn đã thay mọi chỗ. `MULTILINE` chỉ đổi nghĩa `^` và `$`; `DOTALL` mới làm `.` khớp `\n`. Parse một block log nhiều dòng thường cần cả hai: `(?ms)`.
:::
::::

## 3. Regex trong Java

**Ý chính:** compile `Pattern` một lần rồi dùng lại; tạo `Matcher` mới cho mỗi lần so khớp. Các method `split`, `replaceAll` của `String` nhận **regex** chứ không phải text, nên ký tự đặc biệt trong delimiter hay chuỗi thay thế là nguồn bug.

### 3.1. `Pattern` và `Matcher`

`Pattern` bất biến và thread-safe; `Matcher` giữ trạng thái của một lần so khớp nên không thread-safe.

```java
private static final Pattern ORDER_ID = Pattern.compile("ORD-(?<year>\\d{4})-(?<seq>\\d{6})");

Matcher m = ORDER_ID.matcher("refund ORD-2026-000123 approved");
if (m.find()) {
    String year = m.group("year");   // "2026"
    String seq  = m.group("seq");    // "000123"
    int start = m.start();           // vị trí bắt đầu của match
}
```

Ba cách so khớp khác nhau ở chỗ phải khớp bao nhiêu phần input:

| Method | Nghĩa | `\d+` trên `"abc123"` | `\d+` trên `"123abc"` |
|---|---|---|---|
| `matches()` | **toàn bộ** input phải khớp | false | false |
| `lookingAt()` | khớp từ **đầu** input, không cần hết | false | true |
| `find()` | tìm match **tiếp theo** ở bất kỳ đâu | true | true |

`matches()` tự neo hai đầu nên không cần `^...$`; dùng `find()` để validate thì bắt buộc có anchor. Lấy mọi match thành stream (Java 9+):

```java
List<String> ids = ORDER_ID.matcher(text).results()
        .map(r -> r.group(2))   // MatchResult không có group(String) trước Java 20
        .toList();
```

### 3.2. Thay thế, quote và split

```java
"2023-09-12".replaceAll("(?<y>\\d{4})-(?<m>\\d{2})-(?<d>\\d{2})", "${d}/${m}/${y}"); // "12/09/2023"
```

Trong chuỗi thay thế, `$1` và `${name}` là tham chiếu nhóm, `\` là ký tự escape.

:::pitfall[Chuỗi thay thế trong `replaceAll` không phải text thường]{level=mid}
`"price".replaceAll("price", "$5")` ném `IndexOutOfBoundsException: No group 5` vì `$5` là nhóm thứ 5. Bug này nổ ở production khi chuỗi thay thế đến từ dữ liệu (giá tiền, mật khẩu có `$` hoặc `\`). Bọc dữ liệu bằng `Matcher.quoteReplacement(value)`. Không cần regex thì dùng `String.replace(CharSequence, CharSequence)`: nó thay **mọi** chỗ, theo nghĩa đen (tên dễ làm tưởng chỉ thay chỗ đầu).
:::

:::pitfall[`split(".")` trả về mảng rỗng]{level=junior}
Tham số của `split` là regex: `"a.b.c".split(".")` cho mảng **rỗng**, vì `.` khớp mọi ký tự, mọi phần tử đều rỗng, và `split` bỏ chuỗi rỗng ở cuối. Viết `split("\\.")` hoặc `split(Pattern.quote("."))`. Tương tự với `|`, `$`, `+`: `"a|b".split("|")` tách từng ký tự. `Pattern.quote(s)` biến cả chuỗi thành literal, hữu ích khi delimiter đến từ cấu hình.
:::

:::tradeoff[`String.matches/replaceAll/split` hay `Pattern` dựng sẵn]{level=mid}
- `String.matches`, `replaceAll`, `replaceFirst`, `split` **compile lại pattern mỗi lần gọi**. Riêng `split` có đường tắt không qua regex engine: delimiter một ký tự không phải metacharacter (`","`), hoặc hai ký tự gồm `\` và một ký tự không phải chữ hay số (`"\\."`).
- Đo thô (1 triệu lần, không phải JMH): validate email bằng `String.matches` ~500 ns/lần, bằng `static final Pattern` ~240 ns/lần. Phần chênh là chi phí compile và rác.
- Chọn: script, migration, test dùng method của `String` cho gọn; đường request, vòng lặp, consumer Kafka dùng `private static final Pattern`.
:::

### 3.3. Escape trong string literal

Regex nằm trong string literal nên mỗi `\` của regex thành `\\`: `\d+\.\d+` viết `"\\d+\\.\\d+"`, còn một dấu `\` thật cần `"\\\\"`.

::::deep[Pattern dài: regex101, text block và cờ COMMENTS]
- Copy từ regex101 (flavor Java) và để IDE tự escape khi paste vào string (IntelliJ làm việc này).
- Tách thành nhiều đoạn có tên, hoặc dùng cờ `COMMENTS` để chú thích.
- Pattern nhiều dòng đặt trong text block. Text block **không** bỏ được việc escape `\`, chỉ đỡ phải nối chuỗi.

```java
private static final Pattern LOG_LINE = Pattern.compile("""
        ^(?<ts>\\S+)\\s+          # timestamp ISO-8601
        (?<level>INFO|WARN|ERROR)\\s+
        (?<pid>\\d+)\\s+
        (?<logger>\\w+):\\s
        (?<msg>.*)$
        """, Pattern.COMMENTS | Pattern.MULTILINE);
```

Với cờ `COMMENTS`, khoảng trắng trong pattern bị bỏ qua; khoảng trắng cần khớp thật phải viết `\s` hoặc `\ `.
::::

## 4. "Engine regex của Java không tốt"?

**Ý chính:** nhận định này sai. `java.util.regex` là engine backtracking đầy đủ tính năng; cái khác JavaScript là API và cách escape, còn điểm yếu thật (backtracking, không có timeout) thì cả hai cùng có.

Slide khuyên chọn engine JavaScript trên regex101 vì "engine Java chạy không tốt". Thực ra Java có những thứ JavaScript mới có hoặc chưa có: possessive quantifier, atomic group `(?>...)`, `\R`, `\h`, `\G`, `\z`, `\p{...}`, giao và trừ lớp ký tự (`[a-z&&[^aeiou]]`). regex101 có flavor **Java 8**: dùng nó.

::::deep[Bảng khác biệt thật giữa Java và JavaScript]
Đây là nguồn gốc của cảm giác "Java không chạy":

| Chủ đề | Java | JavaScript |
|---|---|---|
| Lấy mọi match | vòng lặp `find()`, `results()` | cờ `g`, `matchAll` |
| Validate | `matches()` tự neo cả chuỗi | phải tự viết `^...$` |
| Escape | `\\` trong string literal | `/\d/` viết thẳng |
| Lookbehind | độ dài tối đa phải xác định | cho độ dài tuỳ ý |
| `\w`, `\d` | ASCII, trừ khi bật `(?U)` | ASCII, cờ `u` không đổi `\w` |
| Possessive, atomic | có | không có possessive; atomic chưa phổ biến |
| Tham chiếu nhóm khi thay thế | `$1`, `${name}` | `$1`, `$<name>` |

:::pitfall[Kiểm regex trên đúng flavor sẽ chạy nó]{level=mid}
Regex đúng trên regex101 flavor JavaScript có thể compile lỗi trong Java (lookbehind không giới hạn, `{n, m}` có dấu cách mà JS coi là literal) hoặc khớp khác đi (`$` trước `\n` cuối, `\w` với Unicode). Quy trình an toàn: thử trên flavor của môi trường chạy (Java 8, PCRE2 cho Nginx, POSIX ERE cho `grep -E`), rồi viết unit test Java gồm cả case **phải khớp** lẫn case **không được khớp**.
:::
::::

Điểm yếu thật của Java (và của JavaScript, PCRE, Python): chúng đều là engine **backtracking** (thử một nhánh, sai thì lùi lại thử nhánh khác), nên vài pattern chạy rất lâu trên input xấu, và Java không có timeout sẵn. Đó là chủ đề của [bài 3](/posts/regex-engine-backtracking-va-redos) và [bài 4](/posts/redos-trong-java-su-co-va-phong-thu).

## Bài tập

Mọi lời giải đã chạy trên JDK 21 (`java Exercises.java`); output ghi trong lời giải.

### Bài 1: Tìm tên file ảnh

Cho danh sách tên file, mỗi dòng một tên (`.git`, `students.json`, `flowers.jpg`, `deers.png`, `index.html`, `river.jpeg`, `db.sql`). Tìm những tên là file ảnh.

::::deep[Lời giải Bài 1]
```java
static final Pattern IMAGE = Pattern.compile(
        "^[^/\\s]+\\.(?:jpe?g|png|gif|webp)$",
        Pattern.MULTILINE | Pattern.CASE_INSENSITIVE);

IMAGE.matcher(files).results().map(MatchResult::group).toList();
// [flowers.jpg, deers.png, river.jpeg]
```

- `MULTILINE` để `^` và `$` neo theo từng dòng; `CASE_INSENSITIVE` để nhận cả `PHOTO.JPG`.
- `[^/\s]+` thay cho `.+`: tên file không chứa `/` hay khoảng trắng. Lớp phủ định nói rõ cái gì không được phép, và không bao giờ vượt qua ranh giới dòng.
- `jpe?g` gộp `jpg` và `jpeg`. Phần đuôi đặt trong `(?:...)` vì chỉ cần gom, không cần lấy ra.
- Kiểm tra đuôi file **không** chứng minh được file là ảnh. Khi nhận upload, đọc magic bytes hoặc dùng thư viện như Apache Tika.
::::

### Bài 2: Tìm số

Mỗi dòng một chuỗi: `1`, `123`, `1234.56`, `57890`, `1,234.78`, `1234A56`. Tìm các dòng là số hợp lệ, gồm số nguyên, số thập phân, và số có dấu phẩy ngăn cách hàng nghìn; loại `1234A56`.

::::deep[Lời giải Bài 2]
```java
static final Pattern NUMBER = Pattern.compile(
        "^(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?$", Pattern.MULTILINE);
// [1, 123, 1234.56, 57890, 1,234.78]
```

Phần nguyên có hai nhánh: có dấu phẩy thì phải đúng nhóm ba chữ số (`1,234`, `12,345,678`, không nhận `12,34`), không có dấu phẩy thì `\d+`. Phần thập phân `(?:\.\d+)?` là tuỳ chọn. Anchor hai đầu là thứ loại `1234A56`: bỏ anchor thì `find()` sẽ khớp `1234` bên trong nó.

Trong code thật, đừng dừng ở regex: sau khi validate, parse bằng `new BigDecimal(s.replace(",", ""))`. Dấu phẩy và dấu chấm còn phụ thuộc locale (người Việt và người Đức viết `1.234,78`); dữ liệu đa locale thì dùng `NumberFormat` theo locale đó.
::::

### Bài 3: Validate email

Khớp `hoanghai34@gmail.com`, `re123@ronin-engineer.com`, `abc.65@example.com`, `tree@earth.solar.uni`; không khớp `admin@`, `deer@forest`, `@ronin.dev`, `a%v@example.com`.

::::deep[Lời giải Bài 3]
```java
static final Pattern EMAIL = Pattern.compile(
        "^[A-Za-z0-9._-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}$");
// 4 địa chỉ đầu: true; 4 địa chỉ sau: false
```

- Local part: chữ, số, `.`, `_`, `-`, ít nhất một ký tự (loại `@ronin.dev`).
- Domain: các label nối bằng dấu chấm, bắt buộc có một TLD từ hai chữ cái trở lên (loại `deer@forest` và `admin@`).

:::pitfall[Regex email "đúng chuẩn" vừa không tồn tại vừa không cần thiết]{level=mid}
Bài tập coi `a%v@example.com` là không hợp lệ, nhưng theo RFC 5322 thì `%` (cùng `+`, `!`, `#`...) hợp lệ ở local part; chặn `+` còn làm hỏng địa chỉ thật như `me+shop@gmail.com`. Regex bao trọn RFC dài hàng nghìn ký tự mà vẫn không trả lời được câu hỏi quan trọng: hộp thư có tồn tại và thuộc về người này không. Thực tế: regex lỏng (đúng một `@`, domain có dấu chấm, tối đa 254 ký tự) hoặc `@Email` của Bean Validation, rồi **gửi email xác nhận**. Regex trong bài vẫn còn lỗ (chấp nhận `a..b@x.com`); với vai trò lọc thô thì chấp nhận được.
:::
::::

## Ghi nhớ

- Giải thích được vì sao `.` không khớp `\n`, và `MULTILINE` khác `DOTALL` ở đâu.
- Biết khi nào dùng `matches()`, `find()`, `lookingAt()`, và vì sao validate bằng `find()` phải có anchor.
- Kể được ba bẫy của `String`: `split(".")`, `$` trong chuỗi thay thế của `replaceAll`, compile lại pattern mỗi lần gọi.
- Phản biện được câu "engine Java không tốt" và nói được điểm yếu thật là gì.
- Biết cách validate email thực tế: regex lỏng cộng email xác nhận.

## Câu hỏi phỏng vấn

### Junior

:::interview[`matches()`, `find()` và `lookingAt()` khác nhau thế nào?]{level=junior}
**`matches()` đòi toàn bộ input khớp, `lookingAt()` đòi khớp từ đầu input, `find()` tìm match tiếp theo ở bất kỳ đâu.**

`matches()` tự neo hai đầu; `lookingAt()` không cần khớp đến cuối; `find()` gọi lặp để lấy các match kế tiếp. Validate dùng `matches()`; tìm hoặc trích xuất dùng `find()` hay `results()`. Dùng `find()` để validate mà quên `^...$` là bug kinh điển: `\d{6}` sẽ chấp nhận `"abc1234567"`.
:::

:::interview[Vì sao `"a.b.c".split(".")` trả về mảng rỗng?]{level=junior}
**Vì tham số của `split` là regex, và `.` khớp mọi ký tự.**

Mọi ký tự đều là delimiter nên mọi phần tử đều rỗng, và `split` bỏ chuỗi rỗng ở cuối, còn lại mảng rỗng. Sửa: `split("\\.")` hoặc `split(Pattern.quote("."))`. Cùng loại bẫy: `|`, `$`, `+`, `*`.
:::

:::interview[Capturing group, non-capturing group và named group dùng khi nào?]{level=junior}
**`(...)` khi cần lấy lại đoạn khớp, `(?:...)` khi chỉ cần gom, `(?<name>...)` khi pattern có nhiều nhóm.**

`(...)` vừa gom vừa nhớ đoạn khớp để lấy ra (`group(1)`) hoặc tham chiếu lại (`\1`, `$1`). `(?:...)` chỉ gom, dùng khi cần áp quantifier hay alternation cho một cụm. `(?<name>...)` lấy bằng `group("name")`, thay thế bằng `${name}`; thêm nhóm mới không làm lệch số thứ tự của các nhóm đã có.
:::

:::interview[`^` và `$` nghĩa là gì, và cờ `MULTILINE` thay đổi gì?]{level=junior}
**Mặc định `^` là đầu input, `$` là cuối input; với `MULTILINE`, chúng khớp ở đầu và cuối mỗi dòng.**

Trong Java, `$` còn khớp trước một `\n` cuối cùng; dùng `\z` cho "đúng cuối". `MULTILINE` không làm `.` khớp xuống dòng; việc đó là của `DOTALL`.
:::

### Mid

:::interview[Lookahead và lookbehind là gì? Cho một ví dụ cần đến chúng.]{level=mid}
**Lookaround kiểm tra một điều kiện tại vị trí hiện tại mà không ăn ký tự, nên phần được kiểm tra không nằm trong match.**

Ví dụ: lấy số hộ chiếu khi số hộ chiếu và số căn cước cùng định dạng 8 chữ số: `(?<=passport (?:number|no): )\d{8}`. Ví dụ khác: mật khẩu có ít nhất một chữ số: `^(?=.*\d).{8,}$`. Trong Java, lookbehind phải có độ dài tối đa xác định được; khi có thể, một capturing group thường đơn giản và portable hơn.
:::

:::interview[Vì sao `replaceAll` với chuỗi thay thế đến từ người dùng có thể ném exception?]{level=mid}
**Vì trong chuỗi thay thế, `$n` là tham chiếu nhóm và `\` là ký tự escape; bọc giá trị bằng `Matcher.quoteReplacement`.**

Giá trị như `"$5"` hay `"C:\path"` sẽ ném `IndexOutOfBoundsException` hoặc `IllegalArgumentException`, hoặc âm thầm ra kết quả sai. Không cần regex thì dùng `String.replace`. Chiều ngược lại: khi đưa text của người dùng vào **pattern**, bọc bằng `Pattern.quote` để ký tự đặc biệt không thành cú pháp regex.
:::

:::interview[`Pattern` có thread-safe không? Nên khai báo thế nào?]{level=mid}
**Có: `Pattern` bất biến, nên khai báo `private static final Pattern X = Pattern.compile(...)` và dùng chung; `Matcher` thì không thread-safe.**

Tạo `Matcher` mới cho mỗi lần dùng bằng `X.matcher(input)`, việc này rẻ. `String.matches`, `replaceAll`, `split` (trừ đường tắt một ký tự) compile lại pattern mỗi lần gọi, nên tránh dùng trên đường xử lý nóng.
:::

:::interview[Validate email bằng regex: bạn làm thế nào?]{level=mid}
**Không viết regex "đúng RFC"; dùng kiểm tra lỏng rồi gửi email xác nhận.**

Regex đúng RFC rất dài, các RFC còn lệch nhau, và không chứng minh được hộp thư tồn tại. Mình dùng kiểm tra lỏng (một `@`, domain có dấu chấm, giới hạn độ dài, hoặc `@Email` của Bean Validation), chuẩn hoá (trim, lowercase phần domain), rồi gửi email xác nhận. Không chặn ký tự hợp lệ như `+`, vì người dùng thật hay dùng `me+tag@gmail.com`.
:::

### Senior

:::interview[Một đồng nghiệp nói "engine regex của Java không tốt, cứ dùng JavaScript trên regex101". Bạn phản hồi thế nào?]{level=senior}
**Engine Java không kém; khác biệt nằm ở API và cách escape, nên thử trên flavor JavaScript rồi copy sang Java chính là cách sinh bug.**

`java.util.regex` có nhiều tính năng (possessive, atomic group, lớp Unicode, `\R`, giao lớp ký tự); khác JavaScript ở API (không có cờ `g`, `matches()` tự neo), escape trong string literal, và giới hạn lookbehind. Nên thử trên flavor Java 8 của regex101 và khoá hành vi bằng unit test. Điểm yếu thật là backtracking: có pattern chạy theo thời gian mũ hoặc đa thức bậc cao, và Java không có timeout sẵn. JavaScript, Python, PCRE cũng vậy, nên đổi flavor không giải quyết được; cần thiết kế pattern cẩn thận, giới hạn độ dài input, hoặc dùng engine thời gian tuyến tính như RE2/J.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| regular expression | /ˈreɡjələr ɪkˈspreʃn/ | biểu thức chính quy | "A regular expression describes the shape of a string, not its meaning." |
| flavor | /ˈfleɪvər/ | biến thể cú pháp của một engine | "Always test the pattern in the same flavor that runs in production." |
| character class | /ˈkærəktər klæs/ | lớp ký tự `[...]` | "A negated character class is safer than a dot here." |
| quantifier | /ˈkwɒntɪfaɪər/ | bộ đếm số lần lặp | "The quantifier applies only to the token right before it." |
| anchor | /ˈæŋkər/ | neo vị trí (`^`, `$`, `\b`) | "Without anchors, find() accepts any string that merely contains a match." |
| word boundary | /wɜːrd ˈbaʊndri/ | ranh giới từ | "I added word boundaries so that car no longer matches inside carpet." |
| capturing group | /ˈkæptʃərɪŋ ɡruːp/ | nhóm bắt | "Named capturing groups make the extraction code self-documenting." |
| backreference | /ˈbækˌrefrəns/ | tham chiếu lại nhóm | "A backreference matches the same text, so it needs anchors to compare whole lines." |
| lookahead / lookbehind | /ˈlʊkəhed/ /ˈlʊkbɪhaɪnd/ | kiểm tra phía sau / phía trước | "Lookbehind asserts the label without including it in the match." |
| greedy / lazy | /ˈɡriːdi/ /ˈleɪzi/ | tham / lười | "The greedy dot swallowed both quoted values; the lazy version stopped at the first quote." |
| escape | /ɪˈskeɪp/ | thoát ký tự đặc biệt | "Use Pattern.quote when the delimiter comes from configuration." |
| replacement string | /rɪˈpleɪsmənt strɪŋ/ | chuỗi thay thế | "Dollar signs in the replacement string are group references." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
