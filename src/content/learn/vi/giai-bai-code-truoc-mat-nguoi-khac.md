---
title: Giải bài code trước mặt người khác
goal: Có một quy trình để đi từ đề bài tới code chạy đúng, và nói ra được mình đang nghĩ gì.
minutes: 35
---

Ở nhà bạn viết được code, còn khi có người ngồi nhìn thì không nghĩ ra gì. Cách khắc phục là làm theo các bước có thứ tự, và tập tới khi thuộc.

## Hỏi lại đề và làm tay một ví dụ trước khi viết code

**Nói lại đề, hỏi những gì đề chưa nói và làm tay một ví dụ, để không viết xong mới biết mình hiểu sai.**

Đề hôm nay: "Cho danh sách số tiền đã chi và một ngân sách. Tìm hai khoản cộng lại đúng bằng ngân sách."

> Em cần trả về vị trí của hai khoản khác nhau, đúng không ạ? Có nhiều cặp thì trả cặp nào cũng được? Không có cặp nào thì trả gì? Danh sách dài cỡ nào?

Giả sử câu trả lời là: đúng, cặp nào cũng được, không có thì trả mảng rỗng, danh sách có thể rất dài. Làm tay với `120, 45, 80, 35` (nghìn đồng), ngân sách `125`:

1. 120 cộng từng số sau nó ra 165, 200, 155, không có tổng nào bằng 125.
2. 45 cộng 80 ra 125. Đáp án là vị trí 1 và 2 (đếm từ 0).

## Viết cách dùng hai vòng lặp O(n²) trước

**Viết cách chậm nhưng đúng trước, vừa viết vừa nói, rồi tính nó tốn bao nhiêu thời gian.**

Việc vừa làm bằng tay là hai vòng lặp lồng nhau:

```java run
import java.util.Arrays;

public class Main {
    static int[] findPair(int[] amounts, int budget) {
        for (int i = 0; i < amounts.length; i++) {
            for (int j = i + 1; j < amounts.length; j++) {
                if (amounts[i] + amounts[j] == budget) {
                    return new int[] {i, j};
                }
            }
        }
        return new int[0];
    }

    public static void main(String[] args) {
        int[] amounts = {120, 45, 80, 35};
        System.out.println(Arrays.toString(findPair(amounts, 125)));
    }
}
```

```output
[1, 2]
```

`j` bắt đầu từ `i + 1` nên không khoản nào bị ghép với chính nó.

Nếu không có đáp án thì phải thử mọi cặp: 10 khoản là 45 cặp, 1.000 khoản là 499.500 cặp. Danh sách dài gấp 10 thì số việc tăng khoảng 100 lần, viết là O(n²), quá chậm với danh sách rất dài.

## Dùng HashMap để giảm thời gian xuống O(n)

**`HashMap` cho biết ngay đã gặp một số chưa và ở đâu, nên chỉ cần đi qua danh sách một lần.**

Khi xét số 80, bạn cần tìm số 45, vì `125 - 80 = 45`. Map lưu các số đã gặp, khoá là số tiền, giá trị là vị trí:

```java trace
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

public class Main {
    static int[] findPair(int[] amounts, int budget) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < amounts.length; i++) {
            Integer other = seen.get(budget - amounts[i]);
            if (other != null) {
                return new int[] {other, i};
            }
            seen.put(amounts[i], i);
        }
        return new int[0];
    }

    public static void main(String[] args) {
        int[] amounts = {120, 45, 80, 35};
        System.out.println(Arrays.toString(findPair(amounts, 125)));
    }
}
```

```output
[1, 2]
```

Danh sách dài gấp 10 thì số việc cũng chỉ gấp 10, viết là O(n). Đổi lại, map có thể giữ gần hết danh sách trong bộ nhớ.

Chạy đúng rồi, hãy tự tìm trường hợp khó và nói thành tiếng:

- Danh sách rỗng: vòng lặp không chạy, hàm trả mảng rỗng.
- Hai khoản 50, ngân sách 100: khi xét khoản sau, map đã có khoản trước.
- Chỉ một khoản 50: nếu ghi vào map trước khi tra, khoản đó bị ghép với chính nó, như đoạn dưới.

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    public static void main(String[] args) {
        int[] amounts = {50, 20};
        int budget = 100;
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < amounts.length; i++) {
            seen.put(amounts[i], i);
            Integer other = seen.get(budget - amounts[i]);
            if (other != null) {
                System.out.println(other + " và " + i);
            }
        }
    }
}
```

```output
0 và 0
```

Vì vậy phải tra map trước, ghi vào map sau.

## Nói ra chỗ đang kẹt và làm theo bảy bước

**Khi kẹt, hãy nói đúng chỗ kẹt, vì bạn im lặng thì người phỏng vấn không biết đường gợi ý.**

Ví dụ: "Em cần biết số này đã gặp chưa mà không phải dò lại". Bảy bước để tập theo:

1. Nói lại đề.
2. Hỏi về dữ liệu vào: có rỗng không, lớn cỡ nào, có trùng không.
3. Làm tay một ví dụ nhỏ.
4. Viết cách đơn giản nhất.
5. Nói cách đó tốn bao nhiêu thời gian và bộ nhớ.
6. Cải tiến nếu cần.
7. Tự thử vài trường hợp khó.

## Tự làm

Đề: "Tìm trong danh sách mã chuyển khoản mã đầu tiên bị ghi lần thứ hai." Với `A7, B2, C9, B2, A7` thì đáp án là `B2`. Không có mã trùng thì trả `null`.

1. Đặt giờ 25 phút, bật ghi âm, đi đủ bảy bước thành tiếng.
2. Viết cách hai vòng lặp trước, chạy đúng rồi mới viết cách dùng `Set`, kiểu tập hợp không chứa phần tử trùng. Nhớ rằng `add` trả về `false` khi phần tử đã có.
3. Thử danh sách rỗng, một mã, và không mã nào trùng.
4. Nghe lại và tìm đoạn im lặng quá 30 giây.

Hôm sau làm lại từ trang trắng, rồi sang [Luyện tập](https://steelreed.com/practice/).

## Tự kiểm tra

::::deep[Vì sao nên nói cách chậm ra trước, dù bạn đã nghĩ tới cách nhanh?]
Nó cho thấy bạn hiểu đề, và nếu cách nhanh bị kẹt thì bạn vẫn có một lời giải chạy đúng.
::::

::::deep[Danh sách có hai khoản cùng 45. Lần `put` thứ hai ghi đè vị trí cũ. Có làm sai kết quả không?]
Với đề này thì không, vì cặp nào cũng được. Nếu đề đòi cặp đứng sớm nhất thì có, lúc đó chỉ ghi khi chưa có khoá.
::::

::::deep[Hết giờ mà cách nhanh chưa xong. Nên làm gì?]
Nói rõ: cách chậm đã chạy đúng, cách nhanh còn thiếu gì. Một lời giải chậm mà đúng tốt hơn một lời giải nhanh chưa chạy được.
::::

## Khi phỏng vấn hỏi

:::interview[Cách của bạn tốn bao nhiêu thời gian và bộ nhớ?]{level=junior}
**Em đi qua danh sách một lần, mỗi lần tra map trung bình tốn như nhau, nên thời gian là O(n). Map có thể giữ tới n phần tử, nên bộ nhớ cũng là O(n).**

Cách hai vòng lặp thì ngược lại: O(n²) thời gian nhưng gần như không tốn thêm bộ nhớ.
:::
