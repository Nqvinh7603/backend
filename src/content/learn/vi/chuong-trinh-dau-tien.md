---
title: Chương trình đầu tiên
goal: Cho máy in vài dòng chữ ra màn hình, và biết code đi qua những bước nào trước khi chạy.
minutes: 12
---

Quán cà phê Mây mới lắp một cái màn hình ở cửa, muốn nó hiện lời chào và giờ đóng cửa. Màn hình không tự biết phải hiện gì. Có người phải viết ra từng dòng cho nó, và hôm nay người đó là bạn.

Bạn chưa cần cài gì cả, code được viết ngay trên trang này.

## Cho màn hình nói ba câu

Bấm chạy đoạn này xem nó in ra gì:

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

Bạn vừa chạy một chương trình (program), tức là một danh sách việc viết sẵn để máy làm theo. Phần chữ viết ra gọi là code, và thứ tiếng dùng để viết ở đây là Java.

Mỗi dòng `IO.println(…)` bảo máy in thứ nằm trong ngoặc ra màn hình rồi xuống dòng. Dấu `;` ở cuối là hết một lệnh, như dấu chấm hết câu. Dòng bắt đầu bằng `//` là lời ghi chú cho người đọc code, máy bỏ qua nó.

Còn `void main()` cùng hai dấu `{` `}` là chỗ chương trình bắt đầu và kết thúc. Bài về hàm sẽ giải thích từng chữ, giờ bạn cứ chép y nguyên.

Giờ nhìn kỹ hai dòng cuối của kết quả. Cùng là `20 + 2` mà một dòng in y nguyên, một dòng ra 22. Khác nhau ở cặp ngoặc kép: có ngoặc kép thì đó là chữ, máy giữ nguyên. Không có thì đó là phép tính, máy tính xong mới in.

## Quên một dấu chấm phẩy

Ai mới viết Java cũng gặp cảnh này, nên gặp luôn bây giờ cho quen:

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

Nhìn hơi sợ, nhưng câu này chỉ đường khá rõ. Trong file `Main.java`, dòng 2, máy đang chờ một dấu `;`, và dấu `^` chỉ đúng chỗ cần thêm.

Để ý là chẳng có dòng nào được in ra, kể cả dòng dưới vốn viết đúng. Muốn hiểu vì sao thì phải xem code đi qua đâu trước khi chạy.

## Từ chữ bạn gõ tới màn hình

Bộ phận tính toán của máy là CPU, và nó không đọc được `IO.println`. Nó chỉ hiểu mã máy, là những dãy số mà mỗi dãy là một việc rất nhỏ. Ở giữa phải có người dịch:

```mermaid
flowchart LR
    A["Code Java"] --> B["Trình biên dịch"]
    B --> C["Bytecode"]
    C --> D["JVM"]
    D --> E["Màn hình"]
```

Người đầu tiên là trình biên dịch (compiler). Nó đọc hết file, soát xem có đúng luật của Java không, sai một chỗ là báo lỗi rồi dừng. Vì vậy thiếu một dấu `;` thì chưa dòng nào được chạy.

Đúng hết thì nó dịch code sang bytecode, một loại lệnh ngắn viết cho JVM đọc. JVM (Java Virtual Machine, máy ảo Java) là một chương trình khác, nó đọc bytecode, sai CPU làm từng việc và đưa chữ ra màn hình.

Sao không dịch thẳng ra mã máy cho nhanh? Vì mỗi loại CPU có một thứ mã máy riêng, Windows với Linux cũng làm việc khác nhau. Java chỉ dịch một lần ra bytecode, còn chuyện hợp với từng máy thì để JVM lo. Trên SteelReed, các bước này chạy ở một máy chủ ở xa rồi kết quả được gửi về trình duyệt của bạn.

## Chữ hoa chữ thường

Một lỗi nữa bạn sẽ gặp sớm:

```java fails
void main() {
    io.println("Quán Mây xin chào");
}
```

```output
error: cannot find symbol
symbol:   variable io
```

`cannot find symbol` là "không tìm thấy cái tên này". Với Java, `IO` và `io` là hai tên khác nhau. Gặp câu này thì soát chính tả trước đã.

## Tự làm

In đủ bốn dòng mà đề yêu cầu, trong đó có một dòng để máy tự tính. Nút "Chạy ví dụ" cho bạn xem code in ra gì, còn "Nộp bài" thì máy so từng dòng với đáp án.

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
