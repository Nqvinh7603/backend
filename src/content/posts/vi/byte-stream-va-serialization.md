---
title: "Java I/O: byte stream, buffer và serialization"
description: "InputStream/OutputStream và Reader/Writer, bọc lồng kiểu Decorator, vì sao buffer nhanh, copy file đúng cách, Serializable, serialVersionUID và rủi ro deserialization."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [byte-stream, buffering, decorator-pattern, serialization, deserialization-security]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java) · [7. Console và file text](/posts/doc-ghi-file-java) · **8. Byte stream và serialization**

[Bài trước](/posts/doc-ghi-file-java) chỉ đọc ghi text. Bài này nhìn vào cả hệ thống class `java.io` bên dưới, để hiểu vì sao cùng là "đọc file" mà có tới năm, sáu cách viết, chọn cách nào trong code thật, và vì sao cơ chế serialization có sẵn của Java bị coi là rủi ro bảo mật.

Bài này gồm byte stream và character stream, cách bọc lồng kiểu Decorator, vì sao buffer giúp nhanh hơn, cách copy file đúng, `InputStream.available()`, `Serializable`, `transient`, `serialVersionUID` và rủi ro deserialization. Nên đọc trước [nhập xuất console và đọc ghi file text](/posts/doc-ghi-file-java). Đây là bài cuối của cụm Java cơ bản; tiếp theo có thể đọc [OOP](/posts/lap-trinh-huong-doi-tuong).

## 1. Byte stream và character stream

Ổ đĩa và mạng chỉ biết **byte**. **Ký tự** chỉ xuất hiện khi giải mã byte theo một bảng mã (charset) như UTF-8. Java tách hai tầng này thành hai họ class:

| | Byte stream | Character stream |
| --- | --- | --- |
| Lớp gốc | `InputStream` / `OutputStream` | `Reader` / `Writer` |
| Đơn vị | `byte` (`read()` trả về 0–255, hết dữ liệu thì -1) | `char` UTF-16 (`read()` trả về mã ký tự, hết thì -1) |
| Dùng cho | Ảnh, audio, video, zip, PDF, dữ liệu nhị phân bất kỳ | Text: `.txt`, `.csv`, `.json`, `.html` |
| Làm việc với file | `FileInputStream`, `FileOutputStream` | `FileReader`, `FileWriter` |
| Có buffer | `BufferedInputStream`, `BufferedOutputStream` | `BufferedReader` (`readLine`), `BufferedWriter` (`newLine`) |
| Cầu nối | | `InputStreamReader` (byte → char), `OutputStreamWriter` (char → byte) |

Các class này được ghép bằng cách **bọc lồng nhau**, đúng mẫu **Decorator**: mỗi lớp bọc thêm một khả năng (buffer, giải mã charset, định dạng) mà vẫn giữ cùng kiểu `InputStream`/`Reader`.

```mermaid
flowchart LR
  F["FileInputStream<br/>đọc byte từ file"] --> R["InputStreamReader<br/>giải mã byte → char theo UTF-8"]
  R --> B["BufferedReader<br/>gom thành khối, có readLine()"]
  B --> P["Code của bạn"]
```

```java
// Đọc text từ một InputStream bất kỳ (file, socket, HTTP body), chỉ rõ charset
try (BufferedReader reader = new BufferedReader(
        new InputStreamReader(new FileInputStream("vi.txt"), StandardCharsets.UTF_8))) {
    String line;
    while ((line = reader.readLine()) != null) {
        System.out.println(line);
    }
}
```

Cầu nối `InputStreamReader` là nơi charset được áp dụng. Giải mã một file UTF-8 bằng ISO-8859-1 thì `"Xin chào Việt Nam"` thành `"Xin chÃ o Viá»t Nam"`: không có exception, chỉ có dữ liệu hỏng. `FileReader`/`FileWriter` trước Java 11 không nhận tham số charset và luôn dùng bảng mã mặc định của máy; từ Java 11 đã có constructor nhận `Charset`. Đóng lớp ngoài cùng là đủ, nó sẽ đóng các lớp bên trong.

## 2. Buffer: vì sao đọc từng byte lại chậm

Mỗi lần `FileInputStream.read()` đọc **một byte** là một lần gọi xuống hệ điều hành (system call), phải chuyển từ user mode sang kernel mode. Một file 20 MB là khoảng 20 triệu system call cho việc đọc và 20 triệu nữa cho việc ghi. Buffer giải quyết việc đó: `BufferedInputStream` đọc một khối 8 KB vào bộ nhớ, các lần `read()` sau lấy từ mảng trong RAM, chỉ khi hết khối mới gọi xuống OS. Phía ghi cũng vậy: `BufferedOutputStream` gom đầy 8 KB (hoặc tới khi `flush()`/`close()`) rồi ghi một lần.

:::tradeoff[Copy file: từng byte, có buffer, `transferTo` hay `Files.copy`]{level=mid}
Mình đo copy một file 20 MB trên JDK 21 (máy mình, chỉ để so thứ bậc):

| Cách | Thời gian |
| --- | --- |
| `FileInputStream.read()` từng byte, không buffer | ~37 giây |
| Bọc `BufferedInputStream`/`BufferedOutputStream`, vẫn đọc từng byte | ~150 ms |
| Tự đọc theo mảng `byte[8192]` | ~15 ms |
| `in.transferTo(out)` (Java 9) | ~10 ms |
| `Files.copy(src, dst)` | ~4 ms |

- Đọc từng byte không buffer chỉ có giá trị minh hoạ, đừng dùng trong code thật.
- Có buffer nhưng vẫn gọi `read()` từng byte thì nhanh hơn rất nhiều, nhưng vẫn tốn một lời gọi method cho mỗi byte.
- Copy giữa hai stream (ví dụ từ HTTP request vào file): `in.transferTo(out)`.
- Copy file sang file: `Files.copy`. JDK và hệ điều hành có thể dùng cơ chế copy trong kernel, không đưa dữ liệu qua heap Java.
:::

:::pitfall[`InputStream.available()` không phải kích thước file]{level=junior}
`available()` trả về **ước lượng** số byte đọc được ngay mà **không phải chờ** (không bị block), không phải tổng kích thước của dữ liệu.

- Với `FileInputStream` trên file cục bộ, nó thường trùng với số byte còn lại, nên code sai vẫn "chạy đúng" trên máy dev.
- Nó trả về `int`, nên file lớn hơn 2 GB thì bị chặn ở `Integer.MAX_VALUE`. Sau khi đã đọc một phần thì nó chỉ còn là phần còn lại.
- Với socket, `System.in`, stream nén, HTTP body thì thường là 0 hoặc chỉ là phần đã về trong buffer.

Cần kích thước file thì dùng `Files.size(path)`. Cần đọc hết stream thì dùng `in.readAllBytes()` (Java 9) hoặc `transferTo`, đừng cấp phát `new byte[in.available()]`.
:::

## 3. Serialization

**Serialization** là biến một object thành dãy byte (để ghi file, gửi qua mạng, đưa vào cache); **deserialization** là dựng lại object từ dãy byte đó. Cơ chế có sẵn của Java dùng `ObjectOutputStream`/`ObjectInputStream`:

```java
class User implements Serializable {
    private static final long serialVersionUID = 1L;
    private String name;
    private transient String password;     // không được ghi ra
    private transient int loginCount = 5;  // đọc lại sẽ là 0, không phải 5
}

try (var out = new ObjectOutputStream(Files.newOutputStream(Path.of("user.bin")))) {
    out.writeObject(user);
}
try (var in = new ObjectInputStream(Files.newInputStream(Path.of("user.bin")))) {
    User u = (User) in.readObject();       // password = null, loginCount = 0
}
```

- `Serializable` là **marker interface**: không có method nào, chỉ đánh dấu "class này cho phép serialize". Mọi field không `transient` cũng phải serializable, nếu không sẽ có `NotSerializableException` lúc chạy.
- `transient` loại field khỏi dữ liệu ghi ra (mật khẩu, cache, connection). Khi đọc lại, field đó mang giá trị mặc định (`null`/`0`/`false`), **không chạy** initializer của field hay constructor của class.
- `serialVersionUID` là "số phiên bản" của class. Lúc đọc, JVM so số trong dữ liệu với số trong class hiện tại; khác nhau thì ném `InvalidClassException`. Không khai báo thì JVM tự tính từ cấu trúc class, nên thêm một method hay field cũng có thể làm file cũ không đọc được nữa. Hãy khai báo tường minh. Giá trị nào cũng được (`1L` là phổ biến), các class khác nhau trùng số cũng không sao; chỉ đổi số khi cố ý muốn phá tương thích.
- IDE cảnh báo thiếu `serialVersionUID` trên custom exception vì `Throwable` implement `Serializable`, nên mọi exception đều serializable.
- Ngày nay bạn hiếm khi tự gọi `ObjectOutputStream`. Bạn gặp nó gián tiếp: Spring Session hoặc cache dùng `JdkSerializationRedisSerializer`, RMI, các hệ thống cũ.

:::til[Record được deserialize qua canonical constructor]{level=senior}
Với class thường, deserialization dựng object **không qua constructor** của class đó, nên mọi kiểm tra trong constructor bị bỏ qua: sửa vài byte trong dữ liệu là tạo được `amount = -5` dù constructor cấm số âm.

Record (Java 16) được xử lý khác: JVM đọc giá trị các component từ dữ liệu rồi **gọi canonical constructor**. Compact constructor `record Money(long amount, String currency) { Money { if (amount < 0) throw ... } }` vì vậy vẫn chạy, và dữ liệu bị sửa sẽ ném `InvalidObjectException`. Nếu buộc phải dùng Java serialization, record an toàn hơn class thường.
:::

:::pitfall[Deserialize dữ liệu không tin cậy có thể dẫn tới thực thi mã từ xa]{level=senior}
`ObjectInputStream.readObject()` dựng **bất kỳ class serializable nào có trên classpath** theo đúng tên ghi trong dữ liệu, và chạy các method như `readObject` của chúng trong quá trình đó. Kẻ tấn công ghép các class có sẵn trong thư viện (Commons Collections, Spring...) thành một chuỗi *gadget* để chạy lệnh tuỳ ý; việc ép kiểu `(User)` diễn ra **sau khi** object đã được dựng xong, nên không chặn được gì. Đây là nguồn của nhiều lỗ hổng nghiêm trọng (WebLogic, Jenkins, JBoss khoảng 2015–2016).

- Không bao giờ deserialize dữ liệu từ nguồn không tin cậy (request, cookie, message queue mở) bằng Java serialization.
- Nếu buộc phải dùng: đặt allow-list bằng `ObjectInputFilter` (JEP 290, Java 9), ví dụ `ObjectInputFilter.Config.createFilter("com.myapp.dto.*;java.base/*;!*")`, hoặc filter toàn JVM qua `-Djdk.serialFilter=...`.
:::

:::tradeoff[Java serialization hay JSON/Protobuf]{level=senior}
| | Java serialization | JSON (Jackson) | Protobuf/Avro |
| --- | --- | --- | --- |
| Đọc được bằng mắt | Không | Có | Không |
| Ngôn ngữ khác đọc được | Chỉ Java | Mọi ngôn ngữ | Mọi ngôn ngữ (có schema) |
| Tiến hoá class | Dễ vỡ (`serialVersionUID`, đổi tên package là hỏng) | Linh hoạt: bỏ qua field lạ, có giá trị mặc định | Có quy tắc rõ ràng về field number |
| Bảo mật | Rủi ro cao (gadget chain) | An toàn nếu tắt default typing đa hình | An toàn |
| Kích thước, tốc độ | Lớn, chậm | Trung bình | Nhỏ, nhanh |

Mặc định chọn JSON cho API, cache và message. Chọn Protobuf/Avro khi cần schema chặt, hiệu năng cao hoặc giao tiếp giữa nhiều service (gRPC, Kafka). Với Redis cache trong Spring, cấu hình `GenericJackson2JsonRedisSerializer` (hoặc serializer JSON tương đương) thay cho serializer JDK mặc định. Java serialization chỉ còn hợp lý khi bắt buộc tương thích hệ thống cũ, và luôn đi kèm `ObjectInputFilter`.
:::

## Bài tập

Đề đã được viết lại ngắn gọn theo cách của mình. Code đã chạy thử trên JDK 21.

**1. Copy một file mp3 bằng `BufferedInputStream`/`BufferedOutputStream` và đo thời gian.** Mở file nguồn bằng `FileInputStream` bọc trong `BufferedInputStream`, mở file đích bằng `FileOutputStream` bọc trong `BufferedOutputStream`, đọc từng byte rồi ghi từng byte, đo thời gian từ lúc bắt đầu tới lúc copy xong và in `Copy completed in XXX ms`. Mình làm thêm hai cách nên dùng trong thực tế để so sánh, và kiểm tra file copy giống hệt file gốc.

```java
import java.io.*;
import java.nio.file.*;

public class CopyTimer {
    // Đúng như đề: bọc buffer rồi copy từng byte
    static void copyByteByByte(Path src, Path dst) throws IOException {
        try (InputStream in = new BufferedInputStream(new FileInputStream(src.toFile()));
             OutputStream out = new BufferedOutputStream(new FileOutputStream(dst.toFile()))) {
            int b;
            while ((b = in.read()) != -1) {
                out.write(b);
            }
        }   // close() của BufferedOutputStream sẽ flush phần còn lại trong buffer
    }

    // Cách nên dùng khi phải copy giữa hai stream
    static void copyWithTransferTo(Path src, Path dst) throws IOException {
        try (InputStream in = Files.newInputStream(src);
             OutputStream out = Files.newOutputStream(dst)) {
            in.transferTo(out);
        }
    }

    static void time(String label, Path src, Path dst, IOAction action) throws IOException {
        long start = System.nanoTime();             // nanoTime đo khoảng thời gian; currentTimeMillis là giờ đồng hồ, có thể bị chỉnh
        action.run(src, dst);
        long ms = (System.nanoTime() - start) / 1_000_000;
        boolean same = Files.mismatch(src, dst) == -1;   // Java 12: -1 nghĩa là hai file giống hệt
        System.out.printf("%-22s %6d ms, giống file gốc: %b%n", label, ms, same);
    }

    interface IOAction { void run(Path src, Path dst) throws IOException; }

    public static void main(String[] args) throws IOException {
        Path src = Path.of("input.mp3");
        System.out.println("Kích thước: " + Files.size(src) + " bytes");
        for (int round = 1; round <= 2; round++) {  // chạy 2 lượt: lượt đầu còn tốn chi phí JIT và page cache
            System.out.println("Lượt " + round);
            time("buffered, từng byte", src, Path.of("copy1.mp3"), CopyTimer::copyByteByByte);
            time("transferTo", src, Path.of("copy2.mp3"), CopyTimer::copyWithTransferTo);
            time("Files.copy", src, Path.of("copy3.mp3"),
                 (s, d) -> Files.copy(s, d, StandardCopyOption.REPLACE_EXISTING));
        }
    }
}
```

Với file 20 MB trên JDK 21, máy mình: lượt 1 là 230 ms / 7 ms / 4 ms, lượt 2 là 140 ms / 3 ms / 3 ms, và cả ba bản copy đều giống hệt file gốc.

- Lượt đầu chậm hơn vì JIT chưa biên dịch vòng lặp và file chưa nằm trong page cache của hệ điều hành. Một lần đo đơn lẻ không đáng tin; muốn đo nghiêm túc thì dùng JMH.
- Đề dùng `System.currentTimeMillis()`. Đo khoảng thời gian thì nên dùng `System.nanoTime()`: `currentTimeMillis` là giờ đồng hồ hệ thống, có thể nhảy khi NTP chỉnh giờ.
- Code trong tài liệu gốc không đóng stream khi có lỗi (và còn thừa một dấu `)`), nên rò rỉ file descriptor nếu copy hỏng giữa chừng. try-with-resources giải quyết việc đó.
- Một senior sẽ chỉ viết `Files.copy(src, dst)` cho file sang file, `in.transferTo(out)` cho stream sang stream, và kiểm tra dung lượng đĩa còn trống hoặc ghi ra file tạm rồi đổi tên nếu file đích đang được người khác đọc.

**2. Đọc và ghi file nhị phân nhỏ bằng `Files`.**

```java
byte[] data = Files.readAllBytes(Path.of("logo.png"));      // cả file vào bộ nhớ: chỉ dùng cho file nhỏ
System.out.println(data.length + " bytes, byte đầu tiên = " + data[0]);   // byte có dấu: 0x89 in ra -119
Files.write(Path.of("sample.bin"), new byte[]{10, 20, 30, 40, 50});
```

Kiểu `byte` của Java có dấu (-128 tới 127), nên byte `0x89` ở đầu file PNG in ra `-119`. Muốn giá trị 0–255 thì dùng `Byte.toUnsignedInt(data[0])` hoặc `data[0] & 0xFF`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Byte stream và character stream khác nhau thế nào? Khi nào dùng loại nào?]{level=junior}
Byte stream (`InputStream`/`OutputStream`) đọc ghi byte thô, dùng cho mọi loại dữ liệu nhị phân: ảnh, audio, zip. Character stream (`Reader`/`Writer`) làm việc với ký tự đã giải mã theo một charset, dùng cho text. `InputStreamReader`/`OutputStreamWriter` là cầu nối giữa hai loại, và nên luôn chỉ rõ charset (`StandardCharsets.UTF_8`).
:::

:::interview[Marker interface là gì? `Serializable` có method nào không?]{level=junior}
Marker interface là interface không có method nào, chỉ dùng để "đánh dấu" class có một khả năng mà JVM hoặc thư viện sẽ kiểm tra lúc chạy. `Serializable` là ví dụ điển hình: `ObjectOutputStream` kiểm tra `instanceof Serializable`, không có thì ném `NotSerializableException`. `Cloneable` cũng vậy. Ngày nay người ta thường dùng annotation cho mục đích này, vì annotation mang được thêm thông tin.
:::

### Mid

:::interview[Vì sao copy file bằng `read()` từng byte lại chậm? `BufferedInputStream` giúp gì? Có dùng `available()` để biết kích thước file được không?]{level=mid}
Mỗi `read()` trên `FileInputStream` là một system call, nên file 20 MB tốn hàng chục triệu lần chuyển sang kernel. `BufferedInputStream` đọc từng khối 8 KB vào RAM rồi phục vụ các lần `read()` từ đó. Trong code thật thì dùng `in.transferTo(out)` hoặc `Files.copy`. `available()` chỉ là ước lượng số byte đọc được mà không bị block, là `int` nên bị chặn ở 2 GB, và với socket thường là 0; kích thước file phải lấy bằng `Files.size`.
:::

:::interview[`serialVersionUID` và `transient` dùng để làm gì?]{level=mid}
`serialVersionUID` là số phiên bản của một class `Serializable`. Khi deserialize, số trong dữ liệu khác số của class hiện tại thì ném `InvalidClassException`. Không khai báo thì JVM tự tính từ cấu trúc class, nên một thay đổi nhỏ cũng phá tương thích; vì vậy nên khai báo tường minh. `transient` loại một field khỏi dữ liệu serialize (mật khẩu, cache, connection); đọc lại thì field đó mang giá trị mặc định, không chạy initializer.
:::

:::interview[Vì sao các class `java.io` lại được bọc lồng nhiều lớp?]{level=mid}
Đó là mẫu Decorator: mỗi lớp bọc thêm đúng một khả năng mà vẫn giữ cùng kiểu (`InputStream` hoặc `Reader`). `FileInputStream` đọc byte từ file, `BufferedInputStream` thêm buffer, `InputStreamReader` thêm việc giải mã charset, `BufferedReader` thêm `readLine`. Nhờ vậy có thể ghép tuỳ ý (buffer cho socket, giải nén `GZIPInputStream` cho HTTP body) mà không cần một class riêng cho mỗi tổ hợp. Đóng lớp ngoài cùng là đủ, nó đóng dây chuyền vào trong.
:::

### Senior

:::interview[Vì sao Java serialization bị coi là rủi ro bảo mật? Nên dùng gì thay thế?]{level=senior}
`readObject()` dựng bất kỳ class serializable nào trên classpath theo tên ghi trong dữ liệu và chạy các hook của chúng trước khi ép kiểu, nên kẻ tấn công có thể ghép các class có sẵn thành gadget chain để thực thi mã từ xa. Ngoài ra định dạng này chỉ Java đọc được, dễ vỡ khi class thay đổi, và cồng kềnh. Thay bằng JSON (Jackson, tắt default typing đa hình) hoặc Protobuf/Avro. Nếu buộc phải dùng thì đặt allow-list bằng `ObjectInputFilter` (JEP 290), và ưu tiên record vì record đi qua canonical constructor khi deserialize.
:::

:::interview[Đo thời gian copy file (hay một đoạn code bất kỳ) thế nào cho đúng?]{level=senior}
Dùng `System.nanoTime()` (đồng hồ đơn điệu), không dùng `currentTimeMillis()` (có thể nhảy khi chỉnh giờ). Chạy nhiều lần và bỏ các lần đầu để JIT kịp biên dịch; với I/O còn phải để ý page cache của hệ điều hành (lần đọc thứ hai không chạm tới đĩa). Đo trên cùng loại phần cứng và filesystem với production. Với micro-benchmark thì dùng JMH, vì nó lo warm-up, fork JVM và tránh việc JIT loại bỏ code "không dùng tới". Báo cáo phân phối (p50, p99), không chỉ một con số trung bình.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| byte stream / character stream | | luồng byte / luồng ký tự | "I use a byte stream for binary files and a reader with an explicit charset for text." |
| system call | /ˈsɪstəm kɔːl/ | lời gọi xuống hệ điều hành | "Buffering cuts the number of system calls from one per byte to one per block." |
| serialization | /ˌsɪriəlaɪˈzeɪʃn/ | chuyển object thành dãy byte | "I'd rather use JSON than Java serialization for anything that crosses a trust boundary." |
| gadget chain | /ˈɡædʒɪt tʃeɪn/ | chuỗi class bị lợi dụng khi deserialize | "Deserializing untrusted data can trigger a gadget chain and lead to remote code execution." |
| decorator pattern | /ˈdekəreɪtər/ | mẫu bọc thêm chức năng | "java.io uses the decorator pattern: each wrapper adds one capability." |
| marker interface | /ˈmɑːrkər/ | interface đánh dấu, không có method | "Serializable is a marker interface checked at runtime." |
| transient | /ˈtrænʃnt/ | không được serialize | "I mark the password field transient so it never ends up in the stream." |
| backward compatibility | /ˈbækwərd/ | tương thích ngược | "Changing serialVersionUID deliberately breaks backward compatibility." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
