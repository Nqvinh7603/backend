---
title: "Regex qua bài tập: cấu hình mạng, log sang CSV, lookbehind và dòng trùng"
description: "Bốn bài regex có lời giải chạy trên JDK 21: tách cấu hình switch bằng named group và nhóm tuỳ chọn, chuyển log ứng dụng thành CSV bằng VS Code, Java, sed và awk, lấy đúng số hộ chiếu bằng lookbehind, và xử lý dòng trùng bằng backreference trước khi chuyển sang công cụ đúng."
date: 2026-11-18
area: java-core
level: mid
kind: practice
series: backend-advanced
tags: [regex, log-parsing, lookbehind, backreference, named-groups]
---

> Cụm bài **Regex**: [1. Cú pháp, Java API và bài tập validate](/posts/regex-cu-phap-va-bai-tap) · **2. Bài tập: cấu hình mạng, log sang CSV, lookbehind, dòng trùng** · [3. Engine, backtracking và catastrophic backtracking](/posts/regex-engine-backtracking-va-redos) · [4. ReDoS trong Java: sự cố và phòng thủ](/posts/redos-trong-java-su-co-va-phong-thu)

Bài này là phần thực hành của cụm regex: bốn bài toán gần với việc thật của backend hơn là validate một ô input. Tách field từ một file cấu hình nhiều dòng, biến log thành CSV để gửi cho team vận hành, lấy đúng một con số khi có con số khác cùng định dạng đứng cạnh, và tìm hay xoá dòng trùng. Bài cuối cùng còn là ví dụ cho một kỹ năng quan trọng không kém: nhận ra lúc nào regex là công cụ sai.

Cần nắm cú pháp ở [bài 1](/posts/regex-cu-phap-va-bai-tap) trước, nhất là named group, lookaround, backreference, và các cờ `MULTILINE`, `DOTALL`. Mọi lời giải đã chạy trên JDK 21 (một file `Exercises.java`, chạy bằng `java Exercises.java`); output ghi ngay dưới code. Pattern nào có nguy cơ chạy chậm với input lớn được phân tích ở [bài 3](/posts/regex-engine-backtracking-va-redos).

## Cách mình kiểm một regex trước khi dùng

Mỗi bài dưới đây đều đi theo cùng một quy trình, và đó cũng là quy trình nên dùng ở dự án thật:

1. **Viết ra input mẫu gồm hai nhóm**: những chuỗi phải khớp, và những chuỗi **gần giống nhưng không được khớp**. Nhóm thứ hai mới là nơi bắt lỗi: `U109` cạnh `U1092`, `1234A56` cạnh `1234.56`, "citizen id" cạnh "passport no".
2. **Thử trên regex101 với đúng flavor** sẽ chạy (Java 8 cho code Java, PCRE2 cho Nginx, POSIX ERE cho `grep -E` và `sed -E`). Tab "Regex Debugger" cho thấy engine đã thử bao nhiêu bước.
3. **Khoá hành vi bằng unit test**, để người sửa pattern sau này biết ngay mình làm hỏng case nào:

```java
@ParameterizedTest
@CsvSource({
    "Passport Number: 31193421, 31193421",
    "passport no: 12183421,     12183421",
    "citizen id: 67192342,      ''"
})
void extractsOnlyPassportNumbers(String line, String expected) {
    assertThat(PassportParser.extract(line).orElse("")).isEqualTo(expected);
}
```

4. **Hỏi câu hỏi về kích thước input**: pattern sẽ chạy trên một dòng 100 ký tự hay trên cả file 2 GB? Nếu là input do người ngoài gửi tới, đọc [bài 3](/posts/regex-engine-backtracking-va-redos) và [bài 4](/posts/redos-trong-java-su-co-va-phong-thu) trước khi đưa lên production.

(Đoạn test trên dùng JUnit 5 và AssertJ, không chạy trong bài; `PassportParser` là lời giải 2 của bài thử thách bên dưới, bọc trong một method trả `Optional`.)

## Bài tập

### Bài 1: Tách cấu hình mạng

Input là cấu hình switch: mỗi block bắt đầu bằng `interface <tên>`, rồi `status on|off`, một dòng `ip address <ip> <mask>`, và có thể có thêm `ip address secondary <ip> <mask>`. Yêu cầu: với mỗi interface, in ra `interface`, `status`, `ip00` (IP chính), `ip01` (IP phụ, `null` nếu không có).

```java
static final Pattern IFACE = Pattern.compile("""
        ^interface\\h+(?<iface>\\S+)\\R\
        status\\h+(?<status>on|off)\\R\
        ip\\h+address\\h+(?<ip00>[\\d.]+\\h+[\\d.]+)\
        (?:\\Rip\\h+address\\h+secondary\\h+(?<ip01>[\\d.]+\\h+[\\d.]+))?""",
        Pattern.MULTILINE);

Matcher m = IFACE.matcher(config);
int i = 1;
while (m.find()) {
    System.out.printf("Match %d: interface=%s status=%s ip00=%s ip01=%s%n",
            i++, m.group("iface"), m.group("status"), m.group("ip00"), m.group("ip01"));
}
// Match 1: interface=Gi1/0/1 status=on ip00=1.1.1.1 255.255.255.0 ip01=2.2.2.2 255.255.255.0
// Match 2: interface=Gi1/0/2 status=off ip00=3.3.3.3 255.255.255.0 ip01=null
```

- Named group cho mỗi field: code đọc `m.group("ip01")` thay vì đếm ngoặc.
- Dòng IP phụ nằm trong `(?:...)?`. Khi nhánh tuỳ chọn không khớp, `group("ip01")` trả `null`, đúng như output yêu cầu.
- `\h` (khoảng trắng ngang) thay cho `\s` để một pattern không vô tình nuốt cả xuống dòng; `\R` khớp cả `\n` lẫn `\r\n` khi file cấu hình được lưu từ Windows.
- `\` ở cuối dòng trong text block nối dòng mà không chèn `\n`, nên pattern vẫn là một dòng.
- `[\d.]+` là cách khớp IPv4 thô: nó nhận cả `999.1.1.1`. Muốn kiểm tra thật thì parse bằng `InetAddress` sau khi tách.

:::pitfall[Nhóm tuỳ chọn không khớp thì `group()` trả về `null`, không phải chuỗi rỗng]{level=mid}
Với `(?:\Rip address secondary (?<ip01>...))?`, interface không có IP phụ vẫn khớp, nhưng `m.group("ip01")` trả về `null`. Code nối chuỗi thì in ra chữ "null", code gọi `.trim()` thì ném `NullPointerException`. Bọc bằng `Optional.ofNullable(m.group("ip01"))`, hoặc kiểm tra `m.start("ip01") == -1`. Ngược lại, nhóm `(?<x>\d*)` khớp 0 ký tự thì trả về `""`. Hai trường hợp này mang hai nghĩa khác nhau: "không có dòng này" và "có dòng nhưng giá trị trống".
:::

Khi cấu hình có nhiều loại dòng hơn hoặc thứ tự dòng thay đổi, một pattern khổng lồ sẽ vỡ. Lúc đó tách block theo `^interface`, rồi parse từng dòng bằng các pattern nhỏ, hoặc viết parser riêng.

### Case study: chuyển log thành CSV

Input là log ứng dụng, gồm hai loại dòng:

```text
2023-09-12T13:23:48.796+07:00  INFO 49211 Application: User U123 claimed voucher V34
2023-09-12T13:23:49.796+07:00  INFO 99211 Application: User U56 logged in
```

Yêu cầu: chỉ lấy các dòng nhận voucher, xuất CSV `timestamp, userId, voucherId`, ví dụ `2023-09-12T13:23:48.796+07:00, U56, V12`. Slide gợi ý làm ngay trong VS Code.

**Cách 1: VS Code find/replace** (bật nút `.*` để dùng regex):

1. Find `^(\S+)\s+INFO\s+\d+\s+Application: User (U\d+) claimed voucher (V\d+)$`, Replace `$1, $2, $3`, bấm Replace All. Các dòng voucher đã thành CSV.
2. Find `^.*Application: .*\n`, Replace để trống. Các dòng còn lại (login) bị xoá, vì dòng CSV không còn chữ "Application:".

Bước 2 lợi dụng việc dòng đã biến đổi trông khác dòng gốc. Cách tổng quát hơn: xoá trước những dòng **không** chứa "claimed voucher" bằng negative lookahead `^(?!.*claimed voucher).*\n`, rồi mới replace.

**Cách 2: Java**, khi việc này thành một job chạy định kỳ:

```java
static final Pattern VOUCHER = Pattern.compile(
        "^(\\S+)\\s+INFO\\s+\\d+\\s+Application: User (U\\d+) claimed voucher (V\\d+)$",
        Pattern.MULTILINE);

String csv = VOUCHER.matcher(log).results()
        .map(r -> r.group(1) + ", " + r.group(2) + ", " + r.group(3))
        .collect(Collectors.joining("\n"));
```

Output ra đúng năm dòng nhận voucher (U123, U78, U56, U11, U12). Với file lớn, đọc từng dòng bằng `Files.lines(path)` và `matcher(line).matches()` thay vì nạp cả file thành một `String`.

**Cách 3: dòng lệnh**, khi đang SSH vào server:

```bash
sed -nE 's/^([^ ]+) +INFO +[0-9]+ +Application: User (U[0-9]+) claimed voucher (V[0-9]+)$/\1, \2, \3/p' app.log
awk '/claimed voucher/ {print $1 ", " $6 ", " $9}' app.log
```

`sed -n` kèm cờ `p` chỉ in những dòng thay được. POSIX ERE không có `\d` hay `\S`, nên phải viết `[0-9]` và `[^ ]`. Bản `awk` không cần regex phức tạp vì log đã tách bằng khoảng trắng.

:::tradeoff[Parse log bằng regex hay ghi log có cấu trúc]{level=senior}
- **Regex trên log text**: không phải sửa ứng dụng, dùng được ngay với log cũ. Nhưng pattern gắn chặt với định dạng message: ai đó đổi "claimed voucher" thành "redeemed voucher" là báo cáo về 0 mà không ai hay.
- **Structured logging** (JSON, hoặc key-value như `event=voucher_claimed userId=U56 voucherId=V12`): cần sửa code, log dài hơn. Đổi lại Loki, Elasticsearch, Datadog lọc được theo field mà không cần regex, và đổi câu chữ message không làm hỏng truy vấn.
- Chọn: regex cho việc một lần hoặc cho log của hệ thống mình không sửa được. Với số liệu nghiệp vụ cần đúng (bao nhiêu voucher đã nhận), ghi event có cấu trúc, hoặc tốt hơn là đếm từ database hay event stream, không đếm từ log.
:::

### Thử thách: chỉ lấy số hộ chiếu

```text
Anton Chigurh, a serial killer, Passport Number: 31193421, Citizen Id: 87693455
Patrick Bateman, a psychopath, citizen id: 67192342, passport no: 12183421
```

Số hộ chiếu và số căn cước cùng định dạng 8 chữ số, nên `\d{8}` không phân biệt được. Nhãn đứng trước số mới là thứ phân biệt, và nhãn có hai cách viết (`Passport Number`, `passport no`), hoa thường lẫn lộn. Gợi ý của slide là "một phép chưa học": lookaround.

**Lời giải 1: lookbehind**, match chỉ gồm con số:

```java
static final Pattern PASSPORT = Pattern.compile(
        "(?<=passport (?:number|no): )\\d{8}", Pattern.CASE_INSENSITIVE);
// [31193421, 12183421]
```

Lookbehind này hợp lệ trong Java vì hai nhánh `number` và `no` có độ dài hữu hạn, nên độ dài tối đa xác định được. Nếu cần chịu nhiều khoảng trắng, viết `\s{1,3}`, đừng viết `\s*` (trên JDK 21, lookbehind có hai `\s*` compile được nhưng không bao giờ khớp; xem [bài 1, mục 2.6](/posts/regex-cu-phap-va-bai-tap)).

**Lời giải 2: capturing group**, chạy ở mọi flavor và chịu được khoảng trắng tuỳ ý:

```java
static final Pattern PASSPORT = Pattern.compile("(?i)passport\\s+(?:number|no)\\s*:\\s*(\\d{8})");
PASSPORT.matcher(text).results().map(r -> r.group(1)).toList(); // [31193421, 12183421]
```

Trong code Java, mình chọn lời giải 2: không vướng giới hạn của lookbehind và dễ đọc hơn. Lookbehind có ích khi công cụ chỉ trả về toàn bộ match, không trả về group (một số ô tìm kiếm của editor, `grep -oP`, rule của vài hệ thống log).

### Bài tập về nhà: dòng trùng

Danh sách user id, mỗi dòng một id: `U123 U234 U452 U341 U123 U789 U1092 U109 U2342 U1092 U603 U745`. Làm ba việc: tìm các dòng trùng, xoá dòng trùng (giữ một bản), xoá dòng trùng **và** cả bản gốc.

**Tìm dòng trùng.** Một dòng là trùng nếu phía sau còn một dòng y hệt:

```java
Pattern dup = Pattern.compile("(?m)^(.+)$(?=[\\s\\S]*^\\1$)");
// [U123, U1092]
```

`[\s\S]*` nhảy qua mọi thứ kể cả xuống dòng; `^\1$` đòi một dòng giống **trọn vẹn** dòng đã bắt.

:::pitfall[Thiếu anchor trong backreference: U109 bị coi là trùng với U1092]{level=mid}
Bản "gần đúng" `(?m)^(.+)$(?=[\s\S]*\1)` trả về `[U123, U234, U1092, U109]`: `U234` "trùng" vì phía sau có `U2342`, `U109` "trùng" vì nằm bên trong `U1092`. Backreference `\1` khớp **chuỗi con**, không khớp cả dòng. Phải neo hai đầu: `^\1$` (với `MULTILINE`). Lỗi kiểu này là lý do test regex luôn cần case "gần giống nhưng không được khớp".
:::

**Xoá dòng trùng, giữ một bản.** Xoá mọi dòng mà phía sau còn bản sao, chỉ cần một lần Replace All, nhưng kết quả giữ bản **cuối**:

```java
users.replaceAll("(?m)^(.+)\\R(?=[\\s\\S]*^\\1$)", "");
// U234 U452 U341 U123 U789 U109 U2342 U1092 U603 U745
```

Muốn giữ bản **đầu** (giữ thứ tự xuất hiện), regex phải xoá các bản phía sau. Java không cho lookbehind dài tuỳ ý, nên lặp lại `replaceFirst` cho tới khi không còn gì đổi:

```java
Pattern later = Pattern.compile("(?m)^(.+)$([\\s\\S]*?)\\R\\1$");
String s = users, prev;
do { prev = s; s = later.matcher(s).replaceFirst("$1$2"); } while (!s.equals(prev));
// U123 U234 U452 U341 U789 U1092 U109 U2342 U603 U745
```

**Xoá dòng trùng và cả bản gốc**, tức chỉ giữ các dòng xuất hiện đúng một lần:

```java
Pattern both = Pattern.compile("(?m)^(.+)\\R((?:[\\s\\S]*?\\R)?)\\1(?:\\R|$)");
String t = users, p;
do { p = t; t = both.matcher(t).replaceFirst("$2"); } while (!t.equals(p));
// U234 U452 U341 U789 U109 U2342 U603 U745
```

Pattern này bắt cặp (bản đầu, bản sau) và chỉ giữ lại đoạn giữa hai bản. Nó đúng với dữ liệu này, kể cả khi một id xuất hiện hai lần; với id xuất hiện ba lần trở lên, bản thứ ba còn sót lại, cần thêm một vòng xử lý.

**Công cụ đúng cho việc này.** Ba lời giải trên là bài luyện tay. Mỗi lookahead `[\s\S]*` quét phần còn lại của input, nên chi phí ít nhất là O(n²) theo số dòng, chưa kể vòng lặp `replaceFirst`. Một file vài trăm nghìn dòng sẽ chạy rất lâu. Dùng cấu trúc dữ liệu thì đều là O(n):

```java
List<String> lines = users.lines().toList();
new LinkedHashSet<>(lines);                       // bỏ trùng, giữ bản đầu và thứ tự
Map<String, Long> count = lines.stream()
        .collect(Collectors.groupingBy(x -> x, LinkedHashMap::new, Collectors.counting()));
count.entrySet().stream().filter(e -> e.getValue() > 1).map(Map.Entry::getKey).toList();  // [U123, U1092]
count.entrySet().stream().filter(e -> e.getValue() == 1).map(Map.Entry::getKey).toList(); // chỉ các dòng không trùng
```

```bash
awk '!seen[$0]++' users.txt                           # bỏ trùng, giữ bản đầu, giữ thứ tự, O(n)
sort users.txt | uniq -d                              # liệt kê dòng trùng
sort users.txt | uniq -u                              # chỉ dòng xuất hiện đúng 1 lần (mất thứ tự)
awk 'NR==FNR{c[$0]++; next} c[$0]==1' users.txt users.txt   # như trên nhưng giữ thứ tự
```

`sort` là O(n log n) nhưng chạy được cả khi file lớn hơn RAM (nó sort ngoài bộ nhớ); `awk` và `LinkedHashSet` cần giữ mọi dòng khác nhau trong bộ nhớ.

:::tradeoff[Regex hay cấu trúc dữ liệu cho bài toán so sánh giữa các dòng]{level=mid}
- Regex mạnh khi mỗi dòng (hoặc mỗi đoạn) được xét **độc lập**: validate, tách field, đổi định dạng.
- Khi phải so một dòng với các dòng khác (trùng, đếm, gom nhóm), regex phải dùng backreference và lookahead quét toàn input: khó đọc, O(n²) trở lên, và có thể chạm giới hạn stack với input dài.
- `HashSet`, `Map` đếm, `awk` hay `sort | uniq` làm cùng việc trong O(n) hoặc O(n log n), rõ ràng hơn, và dễ viết test.
- Dùng regex cho thao tác một lần trong editor với file nhỏ; dùng cấu trúc dữ liệu cho mọi thứ chạy lặp lại.
:::

Muốn luyện phản xạ cú pháp thêm, các bài quiz trên regex101 (mục Quiz) là bài tập tốt: mỗi câu cho sẵn test case phải khớp và không được khớp.

## Câu hỏi phỏng vấn

### Junior

:::interview[Làm sao bỏ dòng trùng mà vẫn giữ thứ tự xuất hiện trong Java?]{level=junior}
Đưa các dòng vào `LinkedHashSet`: `HashSet` bỏ trùng trong O(1) mỗi phần tử, còn phần "linked" giữ thứ tự chèn, nên bản đầu tiên của mỗi dòng được giữ. Với stream: `lines.stream().distinct().toList()` cũng giữ thứ tự gặp đầu tiên. Trên dòng lệnh: `awk '!seen[$0]++' file`.
:::

:::interview[Vì sao phải dùng `sed -E` với `[0-9]` thay vì `\d`?]{level=junior}
`sed` và `grep` dùng POSIX regex. POSIX ERE (`-E`) có `+`, `?`, `|`, `{n,m}` và nhóm không cần escape, nhưng không có các shorthand kiểu Perl như `\d`, `\S` hay lookaround. Viết `[0-9]`, `[^ ]`, hoặc lớp POSIX `[[:digit:]]`, `[[:space:]]`. `grep -P` (GNU) dùng được cú pháp PCRE nhưng không có trên `grep` của macOS.
:::

### Mid

:::interview[Backreference `\1` không có anchor gây ra lỗi gì khi tìm dòng trùng?]{level=mid}
`\1` khớp lại **chuỗi con** đã bắt, ở bất kỳ đâu. Với `(?m)^(.+)$(?=[\s\S]*\1)`, dòng `U109` bị coi là trùng vì nằm trong `U1092`, và `U234` vì nằm trong `U2342`. Phải neo cả dòng: `(?=[\s\S]*^\1$)` với `MULTILINE`. Bài học chung: test regex luôn cần case "gần giống nhưng không được khớp".
:::

:::interview[Một block nhiều dòng có phần tuỳ chọn. Bạn viết pattern và đọc kết quả thế nào?]{level=mid}
Đặt phần tuỳ chọn trong `(?:...)?` và đặt tên cho các nhóm bên trong. Dùng `\R` cho xuống dòng (chịu được `\r\n`) và `\h` cho khoảng trắng ngang, để pattern không vô tình nuốt sang dòng sau. Khi phần tuỳ chọn vắng, `group(name)` trả về `null`, nên bọc bằng `Optional`. Nếu thứ tự các dòng có thể đổi, tách block trước (theo dòng mở đầu) rồi parse từng dòng bằng pattern nhỏ, thay vì một pattern lớn.
:::

### Senior

:::interview[Khi nào bạn không dùng regex dù dùng được?]{level=senior}
Khi bài toán cần so sánh giữa các dòng (trùng, đếm), vì cấu trúc dữ liệu làm trong O(n), còn regex là O(n²) và khó đọc. Khi định dạng có cấu trúc lồng nhau như JSON, HTML, XML hay SQL: regex không parse được ngôn ngữ lồng nhau, nên dùng parser. Khi dữ liệu có thư viện chuyên dụng: `InetAddress` cho IP, `LocalDate.parse` cho ngày, `URI` cho URL, `BigDecimal` hay `NumberFormat` cho số. Và khi có thể đổi phía tạo dữ liệu: structured logging thay cho regex trên message log.
:::

:::interview[Regex trích xuất log của team bỗng ra 0 kết quả sau một lần deploy. Bạn điều tra và phòng ngừa thế nào?]{level=senior}
Nghi đầu tiên là định dạng message đã đổi (sửa câu chữ, thêm field, đổi pattern của logback, đổi locale của timestamp). So một dòng log mới với pattern trên regex101 (flavor đúng) để tìm phần lệch. Phòng ngừa: coi định dạng log là một **hợp đồng**: có unit test dựng dòng log từ chính code logging và chạy pattern lên nó; ưu tiên structured logging với field `event`; đặt alert khi số match giảm về 0 bất thường. Với số liệu nghiệp vụ, lấy từ database hay event stream thay vì từ log.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| named group | /neɪmd ɡruːp/ | nhóm có tên | "Named groups let the code read the field by name instead of counting parentheses." |
| optional group | /ˈɒpʃənl ɡruːp/ | nhóm tuỳ chọn | "When the optional group doesn't participate, group() returns null." |
| backreference | /ˈbækˌrefrəns/ | tham chiếu lại nhóm | "The backreference needs line anchors, otherwise U109 matches inside U1092." |
| lookbehind | /ˈlʊkbɪhaɪnd/ | kiểm tra phía trước vị trí | "Java only accepts a lookbehind with a bounded maximum length." |
| false positive | /fɔːls ˈpɒzətɪv/ | khớp nhầm | "Near-miss test cases are how you catch false positives." |
| near-miss case | /ˈnɪə mɪs keɪs/ | case gần giống nhưng không được khớp | "I always add a near-miss case next to every positive example." |
| structured logging | /ˈstrʌktʃərd ˈlɒɡɪŋ/ | ghi log có cấu trúc | "With structured logging, the query filters on a field instead of parsing the message." |
| one-liner | /ˌwʌn ˈlaɪnər/ | lệnh một dòng | "For a quick look on the server, an awk one-liner is enough." |
| deduplicate | /diːˈdjuːplɪkeɪt/ | bỏ trùng | "LinkedHashSet deduplicates while keeping the original order." |
| quadratic | /kwɒˈdrætɪk/ | bậc hai, O(n²) | "Each lookahead rescans the rest of the file, so the regex approach is quadratic." |
| ad hoc | /ˌæd ˈhɒk/ | làm một lần, tuỳ tình huống | "Regex in the editor is fine for an ad hoc cleanup, not for a recurring job." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
