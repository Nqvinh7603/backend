---
title: Chương trình đầu tiên
goal: Cho máy in vài dòng chữ ra màn hình, và biết code đi qua những bước nào trước khi chạy.
minutes: 12
---

Quán cà phê Mây mới lắp một cái màn hình ở cửa, muốn nó hiện lời chào và giờ đóng cửa. Màn hình không tự biết phải hiện gì. Có người phải viết ra từng dòng cho nó, và hôm nay người đó là bạn.

Bạn chưa cần cài gì cả, code được viết ngay trên trang này.

## In chữ ra màn hình bằng IO.println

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

Bạn vừa chạy một chương trình (program), tức là một danh sách việc viết sẵn để máy làm theo. Phần chữ bạn viết gọi là code, và ngôn ngữ lập trình dùng ở đây là Java.

Mỗi dòng `IO.println(…)` bảo máy in thứ nằm trong ngoặc ra màn hình rồi xuống dòng. Dấu `;` ở cuối là hết một lệnh, như dấu chấm hết câu. Dòng bắt đầu bằng `//` là lời ghi chú cho người đọc code, máy bỏ qua nó.

Còn `void main()` cùng hai dấu `{` `}` là chỗ chương trình bắt đầu và kết thúc. Bài về hàm sẽ giải thích từng chữ, giờ bạn cứ chép y nguyên.

Giờ nhìn kỹ hai dòng cuối của kết quả. Cùng là `20 + 2` mà một dòng in y nguyên, một dòng ra 22. Khác nhau ở cặp ngoặc kép: có ngoặc kép thì đó là chữ, máy giữ nguyên. Không có thì đó là phép tính, máy tính xong mới in.

## Lỗi ';' expected khi thiếu dấu chấm phẩy

Người mới viết Java rất hay quên dấu `;`. Đoạn dưới đây cố ý thiếu một dấu để bạn xem Java báo lỗi thế nào:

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

Thông báo này cho biết lỗi nằm ở đâu. Trong file `Main.java`, dòng 2, Java cần một dấu `;` mà không thấy, và dấu `^` chỉ đúng chỗ cần thêm.

Không có dòng nào được in ra, kể cả dòng dưới vốn viết đúng. Muốn hiểu vì sao thì phải biết Java xử lý code qua những bước nào trước khi chạy.

## Java biên dịch code ra bytecode rồi JVM chạy

Bộ phận tính toán của máy là CPU, và nó không đọc được `IO.println`. Nó chỉ hiểu mã máy, là những dãy số mà mỗi dãy là một việc rất nhỏ. Vì vậy code Java phải được dịch qua vài bước:

```mermaid
flowchart LR
    A["Code Java"] --> B["Trình biên dịch"]
    B --> C["Bytecode"]
    C --> D["JVM"]
    D --> E["Màn hình"]
```

Bước đầu tiên do trình biên dịch (compiler) làm. Đây là chương trình đọc hết file, kiểm tra code có đúng cú pháp Java không, rồi dịch sang dạng khác. Chỉ cần sai một chỗ là nó báo lỗi và không dịch nữa. Vì vậy thiếu một dấu `;` thì chưa dòng nào được chạy.

Nếu không có lỗi, nó dịch code sang bytecode, là các lệnh ngắn dành cho JVM đọc. JVM (Java Virtual Machine, máy ảo Java) là một chương trình khác, nó đọc bytecode, cho CPU chạy từng lệnh và đưa chữ ra màn hình.

Java không dịch thẳng ra mã máy vì mỗi loại CPU có mã máy riêng, và Windows với Linux cũng chạy chương trình theo cách khác nhau. Trình biên dịch chỉ tạo bytecode một lần, còn JVM trên từng máy sẽ chuyển bytecode thành lệnh mà máy đó hiểu. Trên SteelReed, các bước này chạy ở một máy chủ ở xa rồi kết quả được gửi về trình duyệt của bạn.

## Lỗi cannot find symbol khi viết sai chữ hoa, chữ thường

Một lỗi nữa người mới hay gặp là viết sai chữ hoa, chữ thường trong một cái tên:

```java fails
void main() {
    io.println("Quán Mây xin chào");
}
```

```output
error: cannot find symbol
symbol:   variable io
```

`cannot find symbol` là "không tìm thấy cái tên này". Với Java, `IO` và `io` là hai tên khác nhau. Khi gặp lỗi này, việc đầu tiên là kiểm tra lại chính tả của cái tên.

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
