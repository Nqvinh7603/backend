---
title: Chương trình đầu tiên
goal: Cho máy in vài dòng chữ ra màn hình, và biết code đi qua những bước nào trước khi chạy.
minutes: 12
---

Một quán cà phê muốn màn hình ở cửa hiện lời chào và giờ đóng cửa. Máy tính không tự đoán được ý đó, bạn phải viết ra từng việc theo cách mà nó đọc được. Bạn chưa cần cài gì cả, code được viết ngay trên trang này.

## Nói dễ hiểu

**Chương trình** (program) là một danh sách việc viết sẵn để máy tính làm theo. Phần chữ bạn viết ra gọi là **code**. **Java** là một ngôn ngữ để viết code, có từ vựng và luật chấm câu riêng.

Chương trình giống tờ công thức nấu ăn: làm từ trên xuống, xong bước này mới tới bước sau. Khác ở chỗ người nấu thấy công thức thiếu thì tự thêm vào, còn máy chỉ làm đúng những gì bạn viết.

## Viết thử

```java run
void main() {
    // Màn hình ở cửa quán
    IO.println("Quán Mây xin chào");
    IO.println("Hôm nay mở tới 22 giờ");
    IO.println("20 + 2");
    IO.println(20 + 2);
}
```

```output
Quán Mây xin chào
Hôm nay mở tới 22 giờ
20 + 2
22
```

| Phần | Nghĩa |
| --- | --- |
| `void main()` | Nơi chương trình bắt đầu chạy. Bài về hàm sẽ giải thích từng chữ, giờ bạn cứ chép y nguyên. |
| `{` và `}` | Chỗ mở đầu và chỗ kết thúc của danh sách việc. |
| `IO.println(…)` | In thứ nằm trong ngoặc tròn ra màn hình rồi xuống dòng. `println` là viết tắt của "print line". |
| `"…"` | Chữ giữa hai dấu ngoặc kép được giữ nguyên. |
| `;` | Hết một lệnh, giống dấu chấm hết câu. |
| `// …` | Ghi chú cho người đọc. Máy bỏ qua từ `//` tới hết dòng. |

So hai dòng cuối. Có ngoặc kép, `20 + 2` là chữ nên được in y nguyên. Không có ngoặc kép, đó là phép cộng nên máy tính xong mới in.

## Bên trong máy

Bộ xử lý (CPU) là bộ phận tính toán của máy. Nó chỉ hiểu **mã máy**: những dãy số, mỗi dãy là một việc rất nhỏ. Nó không đọc được `IO.println`, nên code phải đi qua vài bước.

```mermaid
flowchart LR
    A["Code Java"] --> B["Trình biên dịch"]
    B --> C["Bytecode"]
    C --> D["JVM"]
    D --> E["Màn hình"]
```

1. Code bạn gõ được lưu thành file `Main.java`, gọi là **mã nguồn** (source code).
2. **Trình biên dịch** (compiler) đọc hết file và soát xem có đúng luật của Java không. Sai một chỗ là nó báo lỗi và dừng, **chưa dòng nào được chạy**.
3. Nếu đúng, nó dịch file đó sang **bytecode**: những lệnh ngắn viết cho JVM đọc.
4. **JVM** (Java Virtual Machine, máy ảo Java) là một chương trình khác. Nó đọc bytecode, cho CPU làm từng việc, và đưa chữ ra màn hình.

Vì sao không dịch thẳng sang mã máy? Vì mỗi loại CPU có mã máy riêng, Windows và Linux cũng làm việc khác nhau. Java dịch một lần ra bytecode, rồi JVM trên từng máy lo phần còn lại.

Trên SteelReed, các bước này diễn ra ở máy chủ, tức là một máy tính ở xa, rồi kết quả được gửi về trình duyệt của bạn.

## Chỗ hay sai

**Quên dấu chấm phẩy.**

```java fails
void main() {
    IO.println("Quán Mây xin chào")
    IO.println("Hôm nay mở tới 22 giờ");
}
```

```output
Main.java:2: error: ';' expected
    IO.println("Quán Mây xin chào")
                                   ^
```

Đọc từ trái sang: file `Main.java`, dòng 2, lỗi "đang chờ dấu `;`". Dấu `^` chỉ chỗ cần thêm.

**Gõ sai chữ hoa, chữ thường.** Với Java, `IO` và `io` là hai tên khác nhau:

```java fails
void main() {
    io.println("Quán Mây xin chào");
}
```

```output
error: cannot find symbol
symbol:   variable io
```

`cannot find symbol` nghĩa là "không tìm thấy cái tên này". Gặp nó, hãy soát chính tả trước.

## Tự làm

In đủ bốn dòng mà đề yêu cầu, trong đó có một dòng để máy tự tính. **Chạy ví dụ** cho bạn xem code in ra gì. **Nộp bài** thì máy chấm so từng dòng với đáp án.

## Tự kiểm tra

::::deep[Chương trình có 10 dòng, chỉ dòng cuối thiếu dấu `;`. Chín dòng trên có được chạy không?]
Không. Trình biên dịch soát cả file trước khi chạy. Còn một lỗi thì chưa có bytecode, nên không có gì để chạy.
::::

::::deep[`IO.println("5 + 5");` và `IO.println(5 + 5);` in ra gì, vì sao khác nhau?]
`5 + 5` và `10`. Trong ngoặc kép là chữ nên giữ nguyên, không có ngoặc kép thì là phép tính.
::::

::::deep[Chuyện gì xảy ra nếu bạn xoá hai dấu `//` ở đầu dòng ghi chú?]
Trình biên dịch đọc câu ghi chú như một lệnh Java. Câu đó sai luật nên nó báo lỗi, chương trình không chạy.
::::

## Khi phỏng vấn hỏi

:::interview[Nhờ đâu một chương trình Java chạy được trên cả Windows lẫn Linux?]{level=junior}
**Java được dịch ra bytecode, và máy nào có JVM thì chạy được bytecode đó.**

Phần khác nhau giữa các máy do JVM lo, nên mỗi hệ điều hành cần một bản JVM riêng. Còn JDK là bộ công cụ để viết Java, gồm trình biên dịch, JVM và thư viện có sẵn.
:::
