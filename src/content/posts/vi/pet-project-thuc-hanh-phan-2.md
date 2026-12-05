---
title: "Luyện phán đoán cho phỏng vấn backend: Java Core, Spring Boot và web"
description: "Câu trả lời học thuộc hỏng ở câu hỏi tiếp theo: bạn sẽ làm gì. Cách trả lời theo chỗ hỏng và bằng chứng, các mặc định nên chọn (equals, tham trị, interface, constructor injection, idempotency), bài tập duyệt code AI viết, chọn thiết kế và đọc sự cố."
date: 2026-11-17
area: java-core
level: junior
access: pro
kind: practice
series: backend-fundamentals
tags: [pass-by-value, equals-hashcode, abstract-class-vs-interface, constructor-injection, https]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · **3. Ôn tập phỏng vấn** · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart LR
  D["Định nghĩa<br/>thuộc lòng"] --> F["Hỏng khi nào"]
  F --> E["Chứng minh bằng<br/>test, lệnh, số đo"]
  E --> Q["Mặc định và<br/>khi nào đổi"]
```

- Câu hỏi phỏng vấn tốt và sự cố production đều hỏi cùng một thứ: "chuyện này hỏng thì bạn làm gì".
- Trả lời bốn bước: một câu định nghĩa, chỗ hỏng, cách chứng minh, lựa chọn mặc định.
- `Integer` so bằng `==` đúng tới 127 rồi sai từ 128; override `equals` thì phải override `hashCode`.
- Java luôn truyền tham trị; overload chọn lúc biên dịch, override chọn lúc chạy.
- POST không idempotent: retry sau timeout là sinh bản ghi trùng nếu thiếu idempotency key.

**Đọc tiếp nếu:** bạn sắp phỏng vấn backend, hoặc hay nhờ AI soạn câu trả lời.
:::

::::sheet
### JDK, JRE và JVM
Ba hộp lồng nhau: **JVM** chạy bytecode, **JRE** thêm thư viện chuẩn để chạy, **JDK** thêm công cụ để viết và build. Từ Java 11 Oracle chỉ phát hành JDK; Temurin vẫn có bản JRE, hoặc tự tạo runtime bằng `jlink`.

```mermaid
flowchart TD
  subgraph JDK["JDK: javac, jar, jshell"]
    subgraph JRE["JRE: thư viện chuẩn"]
      V["JVM: class loader, JIT, GC"]
    end
  end
```

### equals và hashCode
`==` với tham chiếu hỏi "cùng một object không". **`equals()` mặc định chính là `==`**, chỉ so nội dung khi class override nó.

```java
String a = new String("hi"), b = new String("hi");
a == b;        // false: hai object
a.equals(b);   // true: String override
Integer p = 128, q = 128;
p == q;        // false: ngoài cache -128..127
```

### Overload, override, tham trị
**Overload** chọn lúc biên dịch theo kiểu khai báo; **override** chọn lúc chạy theo kiểu thật. Java **luôn truyền tham trị**; với object, thứ được copy là tham chiếu.

| Câu hỏi | Đáp án ngắn |
| --- | --- |
| `Object o = "hi"; print(o)` | gọi bản `print(Object)` |
| Override đổi kiểu trả về? | được, nếu là kiểu con |
| Gán tham số sang object mới? | người gọi không thấy |

### Mặc định nên chọn gì
Chọn mặc định an toàn, chỉ đổi khi có **lý do cụ thể**.

- **Interface** cho hợp đồng; abstract class khi chung trạng thái
- **`ArrayList`**; hai đầu thì `ArrayDeque`
- **Constructor injection**: field `final`, test bằng `new`
- Path variable định danh, query param để lọc

### Web và kể dự án
HTTPS = HTTP trên **TLS**: mã hoá, toàn vẹn, xác thực server. Kể dự án theo **khung sáu ý**, dồn sức vào vấn đề đã giải và kết quả có số.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET | có | có |
| PUT, DELETE | không | có |
| POST | không | không |

### Ghi nhớ
- Override `equals` thì bắt buộc override `hashCode`.
- Getter/setter cho mọi field không phải đóng gói.
- Wrapper luôn so bằng `equals`, không `==`.
- Chỉ ghi lên CV con số tự đo được.
### Điểm phỏng vấn
- Java truyền tham trị hay tham chiếu? → Luôn tham trị, object thì copy tham chiếu.
- Vì sao constructor injection? → Dependency `final`, không bao giờ thiếu.
- ArrayList hay LinkedList? → Gần như luôn ArrayList, nhờ cache locality.
### Lỗi thường gặp
- Nói "Java không có con trỏ" để giải thích tham trị.
- Nói override phải cùng kiểu trả về, quên covariant return type.
- Ghi "p95 < 200 ms" mà không kể được cách đo.
::::

## 1. Vấn đề

Ứng viên trả lời "POST không idempotent" trong năm giây. Câu tiếp: "Gateway retry sau 2 giây timeout, 1,8% đơn đặt phòng bị trùng, bạn làm gì?" thì im lặng. Học thuộc dừng đúng chỗ người hỏi bắt đầu chấm điểm.

## 2. Ý chính

Mỗi kiến thức nền có một **chỗ hỏng** cụ thể, và người phỏng vấn hỏi chỗ hỏng. Trả lời theo bốn bước: **một câu** định nghĩa, **chỗ hỏng** (input nào làm sai), **bằng chứng** (test đỏ, log, số đo), **mặc định** và khi nào đổi.

| Kiến thức | Chỗ hỏng | Ở ngôn ngữ khác |
| --- | --- | --- |
| `==` so danh tính, `equals` so nội dung | `Integer` 128 trở lên so bằng `==` ra `false` | Python `is` với số ngoài -5..256 |
| `equals` đi cùng `hashCode` | `HashSet` chứa hai phần tử "bằng nhau" | Python định nghĩa `__eq__` thì `__hash__` thành `None` |
| Truyền tham trị | gán lại tham số, người gọi không thấy | Go, Python, JavaScript cũng vậy |
| POST không idempotent | retry sau timeout tạo bản ghi trùng | mọi HTTP API có retry |

### 2.1 Mặc định nên chọn, và khi nào đổi

Cột cuối là phần ghi điểm.

| Mặc định | Dùng khi | Không dùng khi (đổi sang) |
| --- | --- | --- |
| Interface cho hợp đồng | cần mock, nhiều nhà cung cấp | lớp con chung trạng thái và khung thuật toán: abstract class |
| `ArrayList` | đọc theo index, duyệt tuần tự | thêm bớt ở hai đầu: `ArrayDeque` |
| Constructor injection, field `final` | dependency bắt buộc | dependency tuỳ chọn: setter injection |
| Path variable `/users/1` | định danh một tài nguyên | lọc, sắp xếp, phân trang: query param |
| `PUT` với id do client tạo | thao tác cần retry an toàn | server sinh id: `POST` + idempotency key |

Kể dự án theo sáu ý: tên, vai trò, quy mô team, chức năng, **vấn đề và cách giải**, **kết quả có số tự đo**. Con số nào trên CV cũng bị hỏi "đo thế nào".

## 3. Trong Java

```java
Integer reserved = 200, requested = 200;
System.out.println(reserved == requested);      // false: ngoài cache -128..127
System.out.println(reserved.equals(requested)); // true

static void print(Object o) { System.out.println("Object"); }
static void print(String s) { System.out.println("String"); }
Object o = "hello";
print(o);            // "Object": overload chọn theo kiểu KHAI BÁO, lúc biên dịch

static void rename(List<String> names)  { names.add("B"); }            // sửa object chung
static void replace(List<String> names) { names = new ArrayList<>(); } // chỉ đổi bản copy
List<String> names = new ArrayList<>(List.of("A"));
rename(names); replace(names);
System.out.println(names);                      // [A, B]
```

Ngôn ngữ khác: C# có `ReferenceEquals` và `Equals`; Node.js so object bằng `===` theo danh tính.

::::deep[Câu hỏi nền hay gặp, trả lời theo chỗ hỏng]
- **JDK, JRE, JVM**: JVM chạy bytecode (JIT, GC); JDK thêm `javac`, `jcmd`. Từ Java 11 Oracle không phát hành JRE riêng; dùng `jlink` hoặc image Temurin.
- **Đóng gói**: getter/setter cho mọi field không phải đóng gói; object tự giữ invariant (`Wallet.withdraw` kiểm số dư). Ưu tiên composition hơn inheritance (fragile base class).
- **`final`** trên biến tham chiếu: không gán lại, object bên trong vẫn đổi được. Field `final` được Java Memory Model đảm bảo hiển thị sau constructor.
- **Overload** chọn lúc biên dịch theo kiểu khai báo; **override** chọn lúc chạy theo kiểu thật. Static method không override được.
- **Spring DI**: constructor injection cho field `final`, test không cần Spring; field injection che dependency.
- **HTTPS**: TLS 1.3 handshake 1 RTT, chứng chỉ chứng minh server; HSTS buộc trình duyệt luôn dùng HTTPS.
::::

## 4. Làm việc với AI

**Giao cho AI:** soạn bộ câu hỏi theo CV của bạn, đóng vai người phỏng vấn hỏi vặn, chấm câu trả lời theo bốn bước.

**Tự kiểm câu trả lời AI soạn:**

- [ ] Có chỗ hỏng cụ thể (input, số), không chỉ định nghĩa.
- [ ] Có cách chứng minh: test, lệnh, metric.
- [ ] Nói được khi nào đổi mặc định.
- [ ] Mọi con số là số bạn tự đo và giải thích được cách đo.

## 5. Bài tập

### Bài 1: Duyệt refactor `Integer` "hành vi không đổi"

AI đổi `int qty` thành `Integer qty` để cho phép null, ghi "chỉ refactor, test vẫn xanh". Test dùng số lượng 2 và 5. Tìm lỗi, nêu test, sửa.

```java
record Line(String sku, Integer qty) {}
boolean sameQuantity(Line ordered, Line shipped) {
    return ordered.qty() == shipped.qty();
}
```

::::deep[Lời giải Bài 1]
- `==` trên hai `Integer` so danh tính. Từ -128 tới 127 `Integer.valueOf` trả object trong cache nên test xanh; từ 128 trở lên mỗi lần boxing ra object mới: `128` ra `false`.
- Test: `@ParameterizedTest` với 127, 128, 1000 và `null`.
- Sửa: `return Objects.equals(ordered.qty(), shipped.qty());`. Mức trên của cache chỉnh được bằng `-XX:AutoBoxCacheMax`, nên test xanh máy này có thể đỏ máy khác.
::::

### Bài 2: Đọc sự cố đặt phòng trùng

Sau khi bật retry ở gateway (timeout 2 giây, retry 1 lần), một giờ: 12.400 `POST /bookings`, 3,1% timeout, 220 đơn trùng (cùng khách, phòng, ngày, cách nhau ~2 giây). Log app không có lỗi. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** request đầu chậm nhưng vẫn thành công; gateway hết 2 giây thì gửi lại, server tạo đơn thứ hai. Khoảng 2 giây giữa hai bản ghi và log sạch là dấu hiệu.
- **15 phút:** tắt retry cho `POST` ở gateway (giữ cho GET); query liệt kê đơn trùng để huỷ hoặc hoàn tiền; báo CSKH.
- **Sửa gốc:** client gửi `Idempotency-Key` (UUID mỗi lần bấm), server lưu key cùng kết quả, gặp lại thì trả kết quả cũ; `UNIQUE (user_id, idempotency_key)` làm lưới cuối. Tìm vì sao request đầu chậm hơn 2 giây.
::::

## Tóm tắt

- Trả lời theo bốn bước: định nghĩa, chỗ hỏng, bằng chứng, mặc định.
- Wrapper so bằng `equals`; override `equals` thì override `hashCode`.
- Java truyền tham trị; overload lúc biên dịch, override lúc chạy.
- POST cần idempotency key trước khi bật retry.
- Kể dự án bằng vấn đề đã giải và số tự đo.

Đọc tiếp: [Phần 4: Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| covariant return type | /koʊˈveriənt rɪˈtɜːrn taɪp/ | kiểu trả về hiệp biến | "An overriding method may return a subtype; that's a covariant return type." |
| diamond problem | /ˈdaɪmənd ˈprɑːbləm/ | vấn đề kim cương | "Java avoids the diamond problem by allowing only one superclass." |
| pass-by-value | /pæs baɪ ˈvæljuː/ | truyền tham trị | "Java is strictly pass-by-value; for objects, the reference is copied." |
| invariant | /ɪnˈveriənt/ | bất biến | "Encapsulation means the object protects its own invariants." |
| constructor injection | /kənˈstrʌktər ɪnˈdʒekʃn/ | tiêm qua constructor | "I prefer constructor injection because the dependencies can be final." |
| idempotent | /ˌaɪdemˈpoʊtənt/ | gọi nhiều lần cùng kết quả | "PUT and DELETE are idempotent, but POST is not." |
| handshake | /ˈhændʃeɪk/ | bắt tay (TLS) | "During the TLS handshake, the client verifies the server's certificate." |
| dynamic dispatch | /daɪˈnæm.ɪk dɪˈspætʃ/ | chọn method lúc chạy | "Overriding relies on dynamic dispatch, so the runtime type decides which method runs." |
| idempotency key | /ˌaɪdemˈpoʊtənsi kiː/ | khoá chống xử lý trùng | "The client sends an idempotency key so a retried POST returns the first result." |
| failure mode | /ˈfeɪljər moʊd/ | cách một thứ hỏng | "Before choosing a default, I ask what its failure mode is." |
