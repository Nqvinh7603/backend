---
title: Chuỗi
goal: Cắt, tìm, so sánh và ghép chữ mà không mắc bẫy của dấu ==.
minutes: 16
---

Sổ chi tiêu có nhóm "Ăn uống". Một người gõ `"  Ăn uống "` rồi nhấn Enter, chương trình trả lời không có nhóm này. Chỗ sai là mấy dấu cách ở hai đầu, chúng không hiện ra trên màn hình.

## Xử lý chuỗi với strip, charAt và substring

**Chuỗi (`String`) là dãy ký tự có chỉ số đếm từ 0. Muốn gọi hàm của chuỗi, viết tên biến, dấu chấm, rồi tên hàm.**

```java run
void main() {
    String note = "  Cà phê sữa ";
    String clean = note.strip();
    IO.println(clean);
    IO.println(clean.length());
    IO.println(clean.charAt(0));
    IO.println(clean.substring(3, 6));
    IO.println(clean.toUpperCase());
    IO.println(clean.contains("sữa"));
}
```

```output
Cà phê sữa
10
C
phê
CÀ PHÊ SỮA
true
```

| Hàm | Trả ra |
| --- | --- |
| `strip()` | Chuỗi đã bỏ khoảng trắng ở hai đầu |
| `length()` | Số ký tự (đa số emoji tính là 2). Có cặp ngoặc tròn, khác với `length` của mảng |
| `charAt(0)` | Ký tự ở chỉ số 0 |
| `substring(3, 6)` | Các ký tự 3, 4, 5, dừng trước 6. `substring(3)` thì lấy tới hết |
| `toUpperCase()` | Chuỗi viết hoa |
| `contains("sữa")` | `true` nếu bên trong có đoạn đó |

Dấu cách cũng là một ký tự. Một ký tự đứng riêng có kiểu `char`, viết trong nháy đơn: `'a'`. Ký tự cuối nằm ở `length() - 1`, lấy ở chỉ số lớn hơn thì gặp lỗi:

```java fails
void main() {
    String code = "abc";
    IO.println(code.charAt(3));
}
```

```output
java.lang.StringIndexOutOfBoundsException
```

Người dùng chỉ nhấn Enter thì bạn nhận chuỗi rỗng `""`, dài 0, và `charAt(0)` cũng gây lỗi này. Kiểm tra độ dài trước khi lấy ký tự.

## Tách chuỗi theo dấu phẩy với split

**`split` cắt một dòng chữ thành mảng chuỗi, tại mỗi chỗ có dấu ngăn cách.**

```java run
void main() {
    String line = "Ăn uống,phở bò,45000";
    String[] parts = line.split(",");
    int amount = Integer.parseInt(parts[2]);
    IO.println(parts[1] + " hết " + amount + " đồng");
}
```

```output
phở bò hết 45000 đồng
```

- `parts[2]` là chữ `"45000"`, muốn tính toán phải qua `parseInt`.
- `.` và `|` có nghĩa đặc biệt với `split`, muốn cắt theo chúng phải viết `"\\."` và `"\\|"`.

## Lưu kết quả của toUpperCase vì String là immutable

**Chuỗi trong Java tạo xong thì không bao giờ đổi (immutable), nên phải gán kết quả của hàm vào một biến.**

```java trace
void main() {
    String name = "lan";
    name.toUpperCase();
    IO.println(name);
    name = name.toUpperCase();
    IO.println(name);
}
```

```output
lan
LAN
```

Dòng 3 tạo ra `"LAN"` nhưng không lưu vào biến nào. Dòng 5 gán chuỗi mới vào `name`, nên lần này in ra `LAN`.

Ghép bằng `+` trong một vòng lặp dài sẽ chậm, vì mỗi vòng chép lại toàn bộ chữ cũ sang chuỗi mới. Khi đó dùng `StringBuilder`: `append` nối thêm vào cuối, `toString()` trả ra chuỗi hoàn chỉnh. Ghép vài chuỗi thì cứ dùng `+`.

```java run
void main() {
    StringBuilder bar = new StringBuilder();
    for (int i = 1; i <= 5; i++) {
        bar.append("*");
    }
    String result = bar.toString();
    IO.println(result);
}
```

```output
*****
```

## So sánh chuỗi bằng equals, không dùng ==

**Khi so nội dung hai chuỗi, luôn dùng `equals`. Dấu `==` có thể ra `false` dù hai chuỗi giống hệt nhau.**

Người dùng gõ đúng chữ `co`:

```java run stdin="co"
void main() {
    String answer = IO.readln();
    IO.println(answer == "co");
    IO.println(answer.equals("co"));
}
```

```output
false
true
```

| Cách so | So cái gì |
| --- | --- |
| `==` | Hai tham chiếu (reference) có trỏ tới cùng một chỗ trong bộ nhớ không |
| `equals` | Từng ký tự, `"Co"` và `"co"` là khác nhau |
| `equalsIgnoreCase` | Từng ký tự, không phân biệt hoa thường |

Đôi lúc `==` vẫn ra `true`, vì các chuỗi giống nhau viết thẳng trong code dùng chung một object. Bạn thử thì đúng, tới lúc người dùng gõ vào mới sai.

## Tự làm

Che số điện thoại trước khi in lên phiếu: giữ 3 số đầu và 3 số cuối, phần giữa thay bằng dấu `*`.

## Tự kiểm tra

::::deep[Sau `String s = " a "; s.strip();` thì `s.length()` bằng mấy?]
Vẫn là 3. `strip()` trả ra chuỗi mới dài 1, nhưng code không lưu nó vào biến nào. Phải viết `s = s.strip();`.
::::

::::deep[Vì sao `substring(0, 3)` cho đúng 3 ký tự?]
Nó lấy các chỉ số 0, 1, 2 và dừng trước 3. Vì không lấy ký tự ở chỉ số bên phải, độ dài đúng bằng hiệu của hai số: 3 − 0. Nhờ vậy `substring(0, 3)` và `substring(3)` ghép lại vừa khít chuỗi ban đầu.
::::

::::deep[Bạn thử `"co" == "co"` thấy ra `true`. Vậy dùng `==` được không?]
Không. Hai chuỗi đó viết thẳng trong code nên Java dùng chung một object. Chuỗi đọc từ bàn phím, từ file hay cắt ra từ chuỗi khác là object riêng, `==` sẽ ra `false`.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao so sánh chuỗi phải dùng equals mà không dùng ==?]{level=junior}
**`==` xem hai biến có trỏ tới cùng một object không, còn `equals` của `String` so nội dung từng ký tự.**

Hai chuỗi cùng nội dung có thể là hai object khác nhau, ví dụ một chuỗi trong code và một chuỗi người dùng gõ. `==` đôi khi ra `true` vì các chuỗi viết thẳng trong code được dùng chung trong một vùng gọi là string pool. Dựa vào điều đó thì code chạy đúng lúc thử và sai lúc có dữ liệu thật.
:::
