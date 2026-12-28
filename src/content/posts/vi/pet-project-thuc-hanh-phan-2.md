---
title: "Luyện phán đoán cho phỏng vấn backend: Java Core, Spring Boot và web"
description: "Trả lời đúng định nghĩa trong năm giây rồi im lặng ở câu tiếp theo là chuyện rất hay gặp khi phỏng vấn. Bài này tập nói tiếp: thứ này hỏng khi nào, biết bằng cách nào, và mình chọn gì."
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
Người phỏng vấn dùng định nghĩa để mở đầu, còn điểm nằm ở câu hỏi sau đó: nó hỏng khi nào và bạn làm gì. Với mỗi kiến thức nền, chuẩn bị sẵn một ví dụ làm nó sai và một lựa chọn mặc định kèm lúc nào thì đổi. Khi kể về dự án, chỉ nói những con số mà bạn tự đo được.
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

"POST có idempotent không?" Bạn đáp ngay: không, gọi hai lần là tạo hai bản ghi. Đúng, và mất năm giây.

Người phỏng vấn hỏi tiếp: "Gateway bên mình vừa bật retry sau 2 giây timeout. Giờ 1,8% đơn đặt phòng bị trùng. Em làm gì?" Nhiều người dừng ở đây, dù câu trả lời đầu tiên đã chứa gần đủ mọi thứ cần dùng.

## Nói tiếp sau định nghĩa

Định nghĩa thì ai ôn cũng nói được, nên nó không giúp người ta phân biệt bạn với người khác. Thứ họ muốn nghe là bạn đã từng thấy nó hỏng, hoặc ít ra đã nghĩ tới. Thử trả lời lại câu trên:

> "POST không idempotent, nên nguy hiểm khi có ai đó tự động gửi lại. Request đầu có thể đã chạy xong, chỉ là câu trả lời về muộn. Em sẽ tìm các cặp đơn giống nhau cách nhau khoảng 2 giây để xác nhận. Trước mắt em tắt retry cho POST, sau đó thêm idempotency key."

Vẫn chừng nửa phút, mà có chỗ hỏng, có cách chứng minh, có việc làm trước và việc làm sau. Bài 2 ở dưới đi hết ca này với số liệu.

Ôn theo cách đó thì mỗi khái niệm chỉ cần nhớ thêm một ví dụ làm nó sai. `equals` không đi cùng `hashCode` thì `HashSet` chứa hai phần tử bằng nhau. Biến `final` vẫn cho sửa object bên trong. Có ví dụ rồi thì định nghĩa tự nhớ ra.

## Hai câu Java tưởng dễ

Câu "Java truyền tham trị hay tham chiếu" làm rối nhiều người vì họ cố nhớ chữ. Nhìn code thì rõ hơn:

```java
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

Xem phần dưới trước. Hàm nhận được một bản sao của tham chiếu, giống như chép số nhà ra một tờ giấy khác. Theo số nhà đó vào sơn lại tường thì chủ nhà thấy. Còn xoá số trên tờ giấy của mình, ghi số khác vào, thì tờ giấy của người kia không đổi. Vậy Java luôn truyền tham trị, và với object thì giá trị được chép là tham chiếu.

Phần trên hỏi về overload. Trong bụng `o` là một `String`, nhưng trình biên dịch chỉ thấy nó được khai báo là `Object`, nên chọn bản `Object`. Override thì ngược lại, chọn lúc chạy theo kiểu thật. Câu nối tiếp thường là "vậy method static có override được không", và câu trả lời là không, vì nó cũng được chọn lúc biên dịch.

## Có sẵn một lựa chọn, và lúc nào thì đổi

"ArrayList hay LinkedList", "interface hay abstract class", "constructor injection hay field injection". Gặp câu so sánh, đừng kể hai cột ưu nhược. Nói bạn chọn gì rồi nói khi nào bạn đổi.

Với danh sách, mình dùng `ArrayList`, và chỉ đổi sang `ArrayDeque` khi thêm bớt ở hai đầu. Với hợp đồng giữa các class thì dùng interface, đổi sang abstract class khi các lớp con có chung trạng thái và chung các bước. Với Spring thì truyền dependency qua constructor, vì field được `final` và lúc test chỉ cần `new`. Một dependency thật sự tuỳ chọn mới dùng setter.

Vế "khi nào thì đổi" cho thấy bạn đã dùng thật. Không nghĩ ra được vế đó thì đấy là chỗ cần ôn thêm.

## Khi họ hỏi về dự án

Nói tên và vai trò của bạn thật nhanh, rồi đi thẳng vào một vấn đề: chuyện gì xảy ra, bạn thử những gì, cuối cùng chọn cách nào, và kết quả. Với dự án đặt phòng trong loạt bài này, chuyện đáng kể là [20 luồng tranh một phòng](https://steelreed.com/posts/pet-project-api-va-trien-khai/).

Viết con số nào lên CV thì chuẩn bị sẵn câu "đo bằng gì". "p95 dưới 200 ms" mà không nói được công cụ, mức tải và số dòng dữ liệu thì tệ hơn là không ghi. Nhờ AI soạn câu trả lời thì được, nhưng con số thì phải là của bạn. Mình thấy AI có ích hơn khi đóng vai người hỏi vặn: dán CV vào, bảo nó cứ hỏi tiếp "rồi sao nữa" cho tới khi bạn bí.

## Bài tập

### Bài 1: "Chỉ refactor, hành vi không đổi"

AI đổi `int qty` thành `Integer qty` để cho phép null và ghi như trên. Test dùng số lượng 2 và 5, vẫn xanh. Tìm lỗi, nêu test, rồi sửa.

```java
record Line(String sku, Integer qty) {}
boolean sameQuantity(Line ordered, Line shipped) {
    return ordered.qty() == shipped.qty();
}
```

::::deep[Lời giải Bài 1]
Với `Integer`, dấu `==` hỏi hai bên có phải cùng một object không. Java giữ sẵn các object từ -128 tới 127 để dùng lại, nên 2 và 5 vẫn đúng. Từ 128 trở lên mỗi lần là một object mới, và đơn 128 cái bị coi là giao thiếu.

Test với 127, 128, 1000 và `null`. Sửa thành `Objects.equals(ordered.qty(), shipped.qty())`. Mức 127 còn chỉnh được bằng cờ `-XX:AutoBoxCacheMax`, nên có khi máy này xanh máy kia đỏ.
::::

### Bài 2: 220 đơn trùng trong một giờ

Sau khi gateway bật retry (timeout 2 giây, thử lại 1 lần), một giờ có 12.400 `POST /bookings`, 3,1% timeout, và 220 đơn trùng: cùng khách, cùng phòng, cùng ngày, cách nhau khoảng 2 giây. Log của app không có lỗi nào. Chuyện gì xảy ra, 15 phút đầu làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Request đầu chậm quá 2 giây nhưng vẫn chạy xong. Gateway không biết điều đó, gửi lại, và app ngoan ngoãn tạo đơn thứ hai. Log sạch vì với app thì cả hai đều thành công. Khoảng cách 2 giây trùng với timeout là bằng chứng.

Trong 15 phút đầu, tắt retry cho `POST` ở gateway, vẫn để cho `GET`. Lấy danh sách 220 đơn, huỷ bản thừa hoặc hoàn tiền, và báo cho bộ phận chăm sóc khách trước khi khách gọi tới.

Sau đó client gửi kèm một `Idempotency-Key` cho mỗi lần bấm, server lưu key trong `UNIQUE (user_id, idempotency_key)`, gặp lại thì trả đơn cũ. Có rồi mới bật retry trở lại. Còn một việc dễ quên: tìm xem vì sao 3,1% request lại mất hơn 2 giây.
::::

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
