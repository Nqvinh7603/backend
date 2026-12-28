---
title: Chuỗi
goal: Cắt, tìm, so sánh và ghép chữ mà không mắc bẫy của dấu ==.
minutes: 16
---

Người dùng gõ nhóm chi là `"  Ăn uống "`, dư vài dấu cách. Chương trình so với `"Ăn uống"` rồi báo không có nhóm này. Nhìn trên màn hình thì hai chữ giống hệt nhau.

## Nói dễ hiểu

**Chuỗi** (`String`) là một dãy ký tự nối tiếp nhau, viết trong nháy kép. Mỗi ký tự có chỉ số đếm từ 0, giống các ô của mảng. Một ký tự đứng riêng có kiểu `char`, viết trong nháy đơn: `'a'`.

Chuỗi có sẵn nhiều hàm, gọi bằng dấu chấm: `note.length()` là hỏi chuỗi `note` dài bao nhiêu.

## Viết thử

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
| `length()` | Số ký tự, tính cả dấu cách (đa số emoji tính là 2). Chuỗi cần cặp ngoặc tròn, mảng thì không |
| `charAt(0)` | Ký tự ở chỉ số 0 |
| `substring(3, 6)` | Đoạn từ chỉ số 3 tới **trước** 6, tức là 3, 4, 5. Viết `substring(3)` thì lấy tới hết |
| `toUpperCase()` | Chuỗi viết hoa |
| `contains("sữa")` | `true` nếu có đoạn đó bên trong |

`split` cắt chuỗi thành một mảng, tại mỗi chỗ gặp dấu bạn chọn. (Vài dấu như `.` và `|` có nghĩa riêng ở đây, dấu phẩy thì không.) Đọc một dòng của Sổ chi tiêu:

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

## Bên trong máy

Chuỗi tạo ra rồi thì **không bao giờ đổi** (immutable). Các hàm ở trên không sửa chuỗi cũ. Khi cần chữ khác đi, chúng trả về cho bạn một chuỗi mới.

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

Dòng 3 có tạo ra `"LAN"`, nhưng không ai giữ nên nó mất. Dòng 5 cất chuỗi mới vào biến `name`. Biến thì đổi được, bản thân chuỗi thì không.

Java làm vậy để nhiều nơi dùng chung một chuỗi mà không sợ nơi này sửa làm nơi kia đổi theo. Đổi lại, ghép chuỗi bằng `+` trong một vòng lặp dài thì tốn: mỗi vòng lại tạo chuỗi mới và chép toàn bộ chữ cũ sang. Khi đó dùng `StringBuilder`, một bảng nháp cho phép viết nối thêm vào cuối:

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

`new StringBuilder()` tạo bảng nháp trống, `append` viết thêm, `toString()` lấy ra chuỗi hoàn chỉnh. Chỉ ghép vài mảnh thì cứ dùng `+`.

## Chỗ hay sai

**So chuỗi bằng `==`.** Ở đây người dùng gõ `co`:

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

Chuỗi là object, biến chỉ giữ đường dẫn tới nó. `==` hỏi "hai đường dẫn có tới cùng một chuỗi không". Chuỗi người dùng gõ và chuỗi trong code là hai chuỗi riêng, nên câu trả lời là không. `equals` mới so từng ký tự. **So chuỗi thì luôn dùng `equals`.**

Lỗi này hay lọt vì có lúc `==` lại ra `true`. Hai chuỗi giống nhau viết thẳng trong code được Java dùng chung làm một. Bạn thử thì đúng, người khác gõ vào thì sai.

`equals` phân biệt hoa thường: `"Co"` khác `"co"`. Muốn bỏ qua hoa thường thì dùng `equalsIgnoreCase`.

**Hỏi ký tự không có.** `"abc"` dài 3, chỉ số cuối là 2:

```java fails
void main() {
    String code = "abc";
    IO.println(code.charAt(3));
}
```

```output
java.lang.StringIndexOutOfBoundsException
```

Ký tự cuối luôn ở `code.length() - 1`. Người dùng cũng có thể nhập chuỗi rỗng (`""`, không có ký tự nào), lúc đó `charAt(0)` cũng lỗi, nên hãy kiểm tra độ dài trước.

## Tự làm

Che số điện thoại trước khi in lên phiếu: giữ 3 số đầu và 3 số cuối, phần giữa thay bằng dấu `*`.

## Tự kiểm tra

::::deep[Sau `String s = " a "; s.strip();` thì `s.length()` bằng mấy?]
Vẫn là 3. `strip()` trả ra chuỗi mới dài 1, nhưng không ai cất nó lại. Phải viết `s = s.strip();`.
::::

::::deep[Vì sao `substring(0, 3)` cho đúng 3 ký tự?]
Nó lấy các chỉ số 0, 1, 2 và dừng trước 3. Bỏ số bên phải ra thì độ dài đúng bằng hiệu của hai số: 3 − 0. Nhờ vậy `substring(0, 3)` và `substring(3)` ghép lại vừa khít chuỗi ban đầu.
::::

::::deep[Bạn thử `"co" == "co"` thấy ra `true`. Vậy dùng `==` được không?]
Không. Hai chuỗi đó viết thẳng trong code nên Java dùng chung một object. Chuỗi đọc từ bàn phím, từ file hay cắt ra từ chuỗi khác là object riêng, `==` sẽ ra `false`.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao so sánh chuỗi phải dùng equals mà không dùng ==?]{level=junior}
**`==` hỏi hai biến có dẫn tới cùng một object không, còn `equals` của `String` so nội dung từng ký tự.**

Hai chuỗi cùng nội dung có thể là hai object khác nhau, ví dụ một chuỗi trong code và một chuỗi người dùng gõ. `==` đôi khi ra `true` vì các chuỗi viết thẳng trong code được dùng chung trong một vùng gọi là string pool. Dựa vào điều đó thì code chạy đúng lúc thử và sai lúc có dữ liệu thật.
:::
