---
title: Chương trình đầu tiên
goal: Cho máy in vài dòng chữ ra màn hình, và biết code đi qua những bước nào trước khi chạy.
minutes: 12
---

Quán cà phê Mây mới lắp một màn hình ở cửa, muốn nó hiện lời chào và giờ đóng cửa. Phải có người viết ra từng dòng cho màn hình đó, và hôm nay là bạn. Bạn chưa cần cài gì, code được viết ngay trên trang này.

## In chữ ra màn hình bằng IO.println

**Mỗi lệnh `IO.println(…)` in thứ nằm trong ngoặc ra màn hình rồi xuống dòng.**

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

Bạn vừa chạy một chương trình (program), tức là danh sách việc viết sẵn để máy làm theo. Phần chữ bạn viết gọi là code, ngôn ngữ lập trình ở đây là Java.

| Trong code | Nghĩa |
| --- | --- |
| `;` | Hết một lệnh, như dấu chấm hết câu |
| `//` ở đầu dòng | Ghi chú cho người đọc, máy bỏ qua |
| `"20 + 2"` | Có ngoặc kép là chữ, in y nguyên |
| `20 + 2` | Không có ngoặc kép là phép tính, tính xong mới in |
| `void main()` và `{` `}` | Chỗ chương trình bắt đầu và kết thúc. Cứ chép y nguyên, bài về hàm sẽ giải thích |

## Lỗi ';' expected khi thiếu dấu chấm phẩy

**Thiếu một dấu `;` thì Java chỉ ra chỗ cần thêm, và không dòng nào được chạy.**

Người mới rất hay quên dấu này. Đoạn dưới đây cố ý thiếu một dấu:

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

Thông báo cho biết: trong file `Main.java`, dòng 2, Java cần một dấu `;` mà không thấy. Dấu `^` chỉ đúng chỗ cần thêm. Dòng dưới viết đúng cũng không được in ra.

## Java biên dịch code ra bytecode rồi JVM chạy

**Java kiểm tra và dịch cả file trước, không có lỗi nào thì mới chạy.**

```mermaid
flowchart LR
    A["Code Java"] --> B["Trình biên dịch"]
    B --> C["Bytecode"]
    C --> D["JVM"]
    D --> E["Màn hình"]
```

1. Trình biên dịch (compiler) là chương trình đọc hết file và kiểm tra cú pháp. Sai một chỗ là nó báo lỗi và dừng.
2. Không có lỗi thì trình biên dịch dịch code sang bytecode, là các lệnh ngắn cho JVM đọc.
3. JVM (Java Virtual Machine, máy ảo Java) là một chương trình khác, đọc bytecode, cho CPU chạy từng lệnh và đưa chữ ra màn hình.

CPU, bộ phận tính toán của máy, chỉ hiểu mã máy: những dãy số, mỗi dãy là một việc rất nhỏ. Mỗi loại CPU có mã máy riêng, nên Java chỉ dịch ra bytecode một lần, rồi JVM trên từng máy chuyển bytecode thành lệnh máy đó hiểu.

Trên SteelReed, các bước này chạy ở một máy chủ ở xa rồi gửi kết quả về trình duyệt của bạn.

## Lỗi cannot find symbol khi viết sai chữ hoa, chữ thường

**Với Java, `IO` và `io` là hai tên khác nhau, nên viết sai chữ hoa, chữ thường là gặp lỗi.**

```java fails
void main() {
    io.println("Quán Mây xin chào");
}
```

```output
error: cannot find symbol
symbol:   variable io
```

`cannot find symbol` là "không tìm thấy cái tên này". Gặp lỗi này thì kiểm tra chính tả của cái tên trước.

## Tự làm

In đủ bốn dòng mà đề yêu cầu, trong đó có một dòng để máy tự tính. Nút "Chạy ví dụ" cho bạn xem code in ra gì, còn "Nộp bài" thì máy so từng dòng với đáp án.

## Tự kiểm tra

::::deep[Chương trình có 10 dòng, chỉ dòng cuối thiếu dấu `;`. Chín dòng trên có được chạy không?]
Không. Trình biên dịch kiểm tra cả file trước khi chạy. Còn một lỗi thì chưa có bytecode, nên không có gì để chạy.
::::

::::deep[`IO.println("5 + 5");` và `IO.println(5 + 5);` in ra gì, vì sao khác nhau?]
`5 + 5` và `10`. Trong ngoặc kép là chữ nên giữ nguyên, không có ngoặc kép thì là phép tính.
::::

::::deep[Chuyện gì xảy ra nếu bạn xoá hai dấu `//` ở đầu dòng ghi chú?]
Trình biên dịch đọc câu ghi chú như một lệnh Java. Câu đó sai cú pháp nên nó báo lỗi, chương trình không chạy.
::::

## Khi phỏng vấn hỏi

:::interview[Nhờ đâu một chương trình Java chạy được trên cả Windows lẫn Linux?]{level=junior}
**Java được dịch ra bytecode, và máy nào có JVM thì chạy được bytecode đó.**

JVM xử lý phần khác nhau giữa các máy, nên mỗi hệ điều hành cần một bản JVM riêng. Còn JDK là bộ công cụ để viết Java, gồm trình biên dịch, JVM và thư viện có sẵn.
:::
