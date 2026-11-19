// Bài luyện tập kiểu LeetCode: mỗi bài là một chương trình Java 21 chạy được ngay (javac Main.java && java Main).
// `starter` có chữ ký + `// TODO`, in "FAIL ..." cho tới khi bạn viết xong; `solution` là cùng chương trình đã giải, in "OK" mọi case.
// Test trong `main` giống hệt nhau giữa starter và solution. `topic` là id node trong roadmap.ts, `post` là slug bài giải thích.
// Thứ tự: theo roadmap, trong mỗi topic từ easy tới hard.

export type PracticeProblem = {
  id: string;
  title: { vi: string; en: string };
  statement: { vi: string; en: string };
  level: "easy" | "medium" | "hard";
  topic: string;
  post: string;
  leetcode?: number;
  starter: string;
  solution: string;
  hints: { vi: string[]; en: string[] };
};

export const practiceProblems: PracticeProblem[] = [
  {
    id: "longest-substring-no-repeat",
    title: { vi: "Chuỗi con dài nhất không lặp ký tự", en: "Longest substring without repeating characters" },
    statement: {
      vi: "Cho một chuỗi `s`, tìm độ dài đoạn con liên tiếp dài nhất mà không có ký tự nào xuất hiện hai lần. Cố gắng làm trong một lần duyệt, O(n). Ví dụ: `\"abcabcbb\"` → `3` (đoạn `\"abc\"`).",
      en: "Given a string `s`, find the length of the longest contiguous substring in which no character appears twice. Aim for a single pass, O(n). Example: `\"abcabcbb\"` → `3` (the substring `\"abc\"`).",
    },
    level: "medium",
    topic: "loops-methods-io",
    post: "mang-va-chuoi-java",
    leetcode: 3,
    starter: String.raw`import java.util.*;

public class Main {
    // Length of the longest substring (contiguous) with no repeated character. Target O(n).
    static int lengthOfLongestSubstring(String s) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> lengthOfLongestSubstring("abcabcbb"));
        check(1, () -> lengthOfLongestSubstring("bbbbb"));
        check(3, () -> lengthOfLongestSubstring("pwwkew"));
        check(0, () -> lengthOfLongestSubstring(""));
        check(4, () -> lengthOfLongestSubstring("abba c"));   // the old a is outside the window: "ba c"
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Length of the longest substring (contiguous) with no repeated character. Target O(n).
    static int lengthOfLongestSubstring(String s) {
        Map<Character, Integer> lastSeen = new HashMap<>();
        int best = 0, start = 0;                       // window is s[start..i]
        for (int i = 0; i < s.length(); i++) {
            Integer prev = lastSeen.put(s.charAt(i), i);
            if (prev != null && prev >= start) start = prev + 1;   // jump past the earlier copy
            best = Math.max(best, i - start + 1);
        }
        return best;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> lengthOfLongestSubstring("abcabcbb"));
        check(1, () -> lengthOfLongestSubstring("bbbbb"));
        check(3, () -> lengthOfLongestSubstring("pwwkew"));
        check(0, () -> lengthOfLongestSubstring(""));
        check(4, () -> lengthOfLongestSubstring("abba c"));   // the old a is outside the window: "ba c"
        done();
    }
}
`,
    hints: {
      vi: [
        "Giữ một cửa sổ `[start, i]` luôn không có ký tự trùng, và mở rộng `i` từng bước.",
        "Lưu vị trí xuất hiện gần nhất của mỗi ký tự trong một `Map<Character, Integer>`.",
        "Khi gặp lại một ký tự mà lần trước nằm trong cửa sổ, nhảy `start` tới ngay sau vị trí cũ đó; nếu lần trước nằm ngoài cửa sổ thì bỏ qua.",
      ],
      en: [
        "Keep a window `[start, i]` that never contains a duplicate, and grow `i` one step at a time.",
        "Remember the last index of every character in a `Map<Character, Integer>`.",
        "When a character repeats and its previous index is inside the window, move `start` just past that index; if the previous index is already outside the window, ignore it.",
      ],
    },
  },
  {
    id: "immutable-team",
    title: { vi: "Class Team bất biến thật sự", en: "A truly immutable Team class" },
    statement: {
      vi: "Class `Team` đã có `final` ở mọi field nhưng vẫn bị sửa được từ bên ngoài: qua list truyền vào constructor và qua list mà `members()` trả ra. Sửa để sau khi tạo, không ai đổi được nội dung team. `withMember` phải trả về team mới và giữ nguyên team cũ. Ví dụ: tạo team từ list `[an, binh]`, rồi người gọi thêm `chi` vào list của họ → team vẫn là `core[an, binh]`.",
      en: "The `Team` class already marks every field `final`, yet it can still be changed from outside: through the list passed to the constructor and through the list returned by `members()`. Fix it so nobody can change a team after it is built. `withMember` must return a new team and leave the old one alone. Example: build a team from the list `[an, binh]`, then the caller adds `chi` to their own list → the team is still `core[an, binh]`.",
    },
    level: "easy",
    topic: "oop-pillars",
    post: "bat-bien-equals-hashcode-va-final",
    starter: String.raw`import java.util.*;

public class Main {
    // Make Team truly immutable: nobody may change a Team after it is built,
    // not through the list passed to the constructor and not through the list returned by members().
    // withMember() returns a NEW team and leaves the old one untouched.
    static final class Team {
        private final String name;
        private final List<String> members;

        Team(String name, List<String> members) {
            this.name = name; this.members = members;   // TODO: this leaks the caller's list
        }

        List<String> members() {
            return members;   // TODO: this lets callers modify the team
        }

        Team withMember(String m) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }

        public String toString() { return name + members; }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("core[an, binh]", () -> {
            List<String> src = new ArrayList<>(List.of("an", "binh"));
            Team t = new Team("core", src);
            src.add("chi");                              // caller changes its own list afterwards
            return t;
        });
        check("UnsupportedOperationException", () -> {
            Team t = new Team("core", new ArrayList<>(List.of("an")));
            try { t.members().add("hacker"); return "modified: " + t; }
            catch (UnsupportedOperationException e) { return e.getClass().getSimpleName(); }
        });
        check("core[an] core[an, binh]", () -> {
            Team a = new Team("core", List.of("an"));
            Team b = a.withMember("binh");
            return a + " " + b;
        });
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Make Team truly immutable: nobody may change a Team after it is built,
    // not through the list passed to the constructor and not through the list returned by members().
    // withMember() returns a NEW team and leaves the old one untouched.
    static final class Team {
        private final String name;
        private final List<String> members;

        Team(String name, List<String> members) {
            this.name = Objects.requireNonNull(name);
            this.members = List.copyOf(members);          // defensive copy, also unmodifiable
        }

        List<String> members() {
            return members;                               // already unmodifiable, safe to share
        }

        Team withMember(String m) {
            List<String> next = new ArrayList<>(members);
            next.add(m);
            return new Team(name, next);
        }

        public String toString() { return name + members; }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("core[an, binh]", () -> {
            List<String> src = new ArrayList<>(List.of("an", "binh"));
            Team t = new Team("core", src);
            src.add("chi");                              // caller changes its own list afterwards
            return t;
        });
        check("UnsupportedOperationException", () -> {
            Team t = new Team("core", new ArrayList<>(List.of("an")));
            try { t.members().add("hacker"); return "modified: " + t; }
            catch (UnsupportedOperationException e) { return e.getClass().getSimpleName(); }
        });
        check("core[an] core[an, binh]", () -> {
            Team a = new Team("core", List.of("an"));
            Team b = a.withMember("binh");
            return a + " " + b;
        });
        done();
    }
}
`,
    hints: {
      vi: [
        "`final` chỉ khoá tham chiếu, không khoá object mà nó trỏ tới.",
        "Copy list ngay trong constructor (defensive copy). `List.copyOf` vừa copy vừa trả về list không sửa được.",
        "Nếu list bên trong đã không sửa được thì `members()` trả thẳng nó ra là an toàn; `withMember` tạo `ArrayList` mới, thêm phần tử rồi gọi constructor.",
      ],
      en: [
        "`final` only locks the reference, not the object it points to.",
        "Copy the list inside the constructor (a defensive copy). `List.copyOf` copies and returns an unmodifiable list in one call.",
        "Once the inner list is unmodifiable, `members()` can return it directly; `withMember` builds a new `ArrayList`, adds the element and calls the constructor.",
      ],
    },
  },
  {
    id: "split-bill",
    title: { vi: "Chia hoá đơn bằng BigDecimal", en: "Split a bill with BigDecimal" },
    statement: {
      vi: "Chia số tiền `total` (2 chữ số thập phân) cho `n` người. Các phần phải cộng lại **đúng bằng** `total`, không mất hay thừa một xu; phần dư chia cho những người đầu tiên, mỗi người thêm 0.01. Không dùng `double`. Ví dụ: `100.00` chia 3 → `[33.34, 33.33, 33.33]`.",
      en: "Split `total` (2 decimal places) among `n` people. The parts must add up to **exactly** `total`, not one cent more or less; the leftover cents go to the first people, 0.01 each. Do not use `double`. Example: `100.00` split 3 ways → `[33.34, 33.33, 33.33]`.",
    },
    level: "medium",
    topic: "class-design",
    post: "wrapper-bigdecimal-va-string",
    starter: String.raw`import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

public class Main {
    // Split total among n people in whole units of the currency's smallest step (2 decimals).
    // The parts must add up EXACTLY to total; the leftover cents go one each to the first people.
    // Example: 100.00 / 3 -> [33.34, 33.33, 33.33]. Never use double for money.
    static List<BigDecimal> split(BigDecimal total, int n) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static String sum(List<BigDecimal> xs) { return xs.stream().reduce(BigDecimal.ZERO, BigDecimal::add).toString(); }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[33.34, 33.33, 33.33]", () -> split(new BigDecimal("100.00"), 3));
        check("100.00", () -> sum(split(new BigDecimal("100.00"), 3)));      // no cent lost
        check("[0.34, 0.33, 0.33]", () -> split(new BigDecimal("1"), 3));
        check("[5.00, 5.00]", () -> split(new BigDecimal("10"), 2));
        check("[0.01, 0.00, 0.00]", () -> split(new BigDecimal("0.01"), 3));
        done();
    }
}
`,
    solution: String.raw`import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

public class Main {
    // Split total among n people in whole units of the currency's smallest step (2 decimals).
    // The parts must add up EXACTLY to total; the leftover cents go one each to the first people.
    // Example: 100.00 / 3 -> [33.34, 33.33, 33.33]. Never use double for money.
    static List<BigDecimal> split(BigDecimal total, int n) {
        if (n <= 0) throw new IllegalArgumentException("n must be positive");
        long cents = total.setScale(2, RoundingMode.UNNECESSARY).movePointRight(2).longValueExact();
        long base = cents / n, extra = cents % n;          // the first extra people pay one cent more
        List<BigDecimal> parts = new ArrayList<>(n);
        for (int i = 0; i < n; i++) parts.add(BigDecimal.valueOf(base + (i < extra ? 1 : 0), 2));
        return parts;
    }

    static String sum(List<BigDecimal> xs) { return xs.stream().reduce(BigDecimal.ZERO, BigDecimal::add).toString(); }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[33.34, 33.33, 33.33]", () -> split(new BigDecimal("100.00"), 3));
        check("100.00", () -> sum(split(new BigDecimal("100.00"), 3)));      // no cent lost
        check("[0.34, 0.33, 0.33]", () -> split(new BigDecimal("1"), 3));
        check("[5.00, 5.00]", () -> split(new BigDecimal("10"), 2));
        check("[0.01, 0.00, 0.00]", () -> split(new BigDecimal("0.01"), 3));
        done();
    }
}
`,
    hints: {
      vi: [
        "Đổi số tiền ra đơn vị nhỏ nhất (xu) dưới dạng `long`, chia nguyên để có phần cơ bản và phần dư.",
        "`movePointRight(2)` rồi `longValueExact()` đổi sang xu; `BigDecimal.valueOf(cents, 2)` đổi ngược lại với đúng scale 2.",
        "Người thứ `i` nhận `base + (i < remainder ? 1 : 0)` xu.",
      ],
      en: [
        "Convert the amount to the smallest unit (cents) as a `long`, then use integer division for the base share and the remainder.",
        "`movePointRight(2)` followed by `longValueExact()` gives cents; `BigDecimal.valueOf(cents, 2)` converts back with scale 2.",
        "Person `i` gets `base + (i < remainder ? 1 : 0)` cents.",
      ],
    },
  },
  {
    id: "parse-config-exception",
    title: { vi: "Đọc cấu hình với custom exception", en: "Parse config with a custom exception" },
    statement: {
      vi: "Viết checked exception `InvalidConfigException` giữ tên key lỗi, message dạng `\"<key>: <lý do>\"` và giữ nguyên cause gốc. Sau đó viết `readInt` đọc giá trị số nguyên của một key từ các dòng `k=v` và kiểm tra nằm trong `[min, max]`. Ba lý do lỗi: `missing`, `not a number` (giữ `NumberFormatException` làm cause), `must be between <min> and <max>`. Ví dụ: dòng `pool=abc` với key `pool` → ném lỗi có message `\"pool: not a number\"`.",
      en: "Write a checked exception `InvalidConfigException` that keeps the bad key, has the message `\"<key>: <reason>\"` and keeps the original cause. Then write `readInt`, which reads the integer value of a key from `k=v` lines and checks it lies in `[min, max]`. Three failure reasons: `missing`, `not a number` (keep the `NumberFormatException` as the cause), `must be between <min> and <max>`. Example: the line `pool=abc` with key `pool` → throws with message `\"pool: not a number\"`.",
    },
    level: "easy",
    topic: "exceptions",
    post: "exception-trong-java",
    starter: String.raw`import java.util.*;

public class Main {
    // A checked exception that names the bad key, so the caller can show a useful error.
    static class InvalidConfigException extends Exception {
        // TODO: keep the key, build the message "<key>: <reason>", keep the original cause
    }

    // Read the integer value of key from "k=v" lines and check it is within [min, max].
    // Missing key -> reason "missing"; not a number -> reason "not a number" (keep the
    // NumberFormatException as the cause); out of range -> reason "must be between <min> and <max>".
    static int readInt(List<String> lines, String key, int min, int max) throws InvalidConfigException {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static final List<String> CONF = List.of("host = db.local", "port = 5432", "pool=abc", "timeout=99999");

    static String tryRead(String key) {
        try { return String.valueOf(readInt(CONF, key, 1, 65535)); }
        catch (InvalidConfigException e) {
            return e.getMessage() + (e.getCause() == null ? "" : " (cause " + e.getCause().getClass().getSimpleName() + ")");
        }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("5432", () -> tryRead("port"));
        check("pool: not a number (cause NumberFormatException)", () -> tryRead("pool"));
        check("timeout: must be between 1 and 65535", () -> tryRead("timeout"));
        check("retries: missing", () -> tryRead("retries"));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // A checked exception that names the bad key, so the caller can show a useful error.
    static class InvalidConfigException extends Exception {
        private final String key;
        InvalidConfigException(String key, String reason, Throwable cause) {
            super(key + ": " + reason, cause);
            this.key = key;
        }
        String key() { return key; }
    }

    // Read the integer value of key from "k=v" lines and check it is within [min, max].
    // Missing key -> reason "missing"; not a number -> reason "not a number" (keep the
    // NumberFormatException as the cause); out of range -> reason "must be between <min> and <max>".
    static int readInt(List<String> lines, String key, int min, int max) throws InvalidConfigException {
        String raw = null;
        for (String line : lines) {
            int eq = line.indexOf('=');
            if (eq > 0 && line.substring(0, eq).trim().equals(key)) raw = line.substring(eq + 1).trim();
        }
        if (raw == null) throw new InvalidConfigException(key, "missing", null);
        int value;
        try {
            value = Integer.parseInt(raw);
        } catch (NumberFormatException e) {
            throw new InvalidConfigException(key, "not a number", e);   // wrap, don't swallow
        }
        if (value < min || value > max) throw new InvalidConfigException(key, "must be between " + min + " and " + max, null);
        return value;
    }

    static final List<String> CONF = List.of("host = db.local", "port = 5432", "pool=abc", "timeout=99999");

    static String tryRead(String key) {
        try { return String.valueOf(readInt(CONF, key, 1, 65535)); }
        catch (InvalidConfigException e) {
            return e.getMessage() + (e.getCause() == null ? "" : " (cause " + e.getCause().getClass().getSimpleName() + ")");
        }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("5432", () -> tryRead("port"));
        check("pool: not a number (cause NumberFormatException)", () -> tryRead("pool"));
        check("timeout: must be between 1 and 65535", () -> tryRead("timeout"));
        check("retries: missing", () -> tryRead("retries"));
        done();
    }
}
`,
    hints: {
      vi: [
        "Kế thừa `Exception` (không phải `RuntimeException`) để người gọi buộc phải xử lý; gọi `super(message, cause)`.",
        "Tách key và value bằng `indexOf('=')` rồi `trim()` cả hai phía; nhớ dòng `host = db.local` có khoảng trắng.",
        "Bắt `NumberFormatException` và ném lại exception của bạn kèm cause, đừng nuốt lỗi hay chỉ log.",
      ],
      en: [
        "Extend `Exception` (not `RuntimeException`) so callers have to handle it; call `super(message, cause)`.",
        "Split key and value with `indexOf('=')` and `trim()` both sides; the line `host = db.local` has spaces.",
        "Catch `NumberFormatException` and rethrow your exception with it as the cause; do not swallow it or just log it.",
      ],
    },
  },
  {
    id: "two-sum",
    title: { vi: "Two Sum với HashMap", en: "Two sum with a HashMap" },
    statement: {
      vi: "Cho mảng số nguyên và một `target`, trả về chỉ số `{i, j}` (i < j) của hai phần tử có tổng bằng `target`, hoặc mảng rỗng nếu không có. Một phần tử không được ghép với chính nó. Làm trong một lần duyệt, O(n). Ví dụ: `[2, 7, 11, 15]`, target `9` → `[0, 1]`.",
      en: "Given an int array and a `target`, return the indices `{i, j}` (i < j) of two elements that add up to `target`, or an empty array if there are none. An element cannot pair with itself. Do it in one pass, O(n). Example: `[2, 7, 11, 15]`, target `9` → `[0, 1]`.",
    },
    level: "easy",
    topic: "linear-structures",
    post: "java-collections-list-set-map",
    leetcode: 1,
    starter: String.raw`import java.util.*;

public class Main {
    // Return the indices {i, j} (i < j) of the two numbers that add up to target,
    // or an empty array if there are none. One pass, O(n).
    static int[] twoSum(int[] nums, int target) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[0, 1]", () -> Arrays.toString(twoSum(new int[]{2, 7, 11, 15}, 9)));
        check("[1, 2]", () -> Arrays.toString(twoSum(new int[]{3, 2, 4}, 6)));
        check("[0, 1]", () -> Arrays.toString(twoSum(new int[]{3, 3}, 6)));      // duplicates
        check("[]", () -> Arrays.toString(twoSum(new int[]{1, 2, 3}, 7)));
        check("[0, 2]", () -> Arrays.toString(twoSum(new int[]{-4, 1, 9}, 5)));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Return the indices {i, j} (i < j) of the two numbers that add up to target,
    // or an empty array if there are none. One pass, O(n).
    static int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();       // value -> index
        for (int j = 0; j < nums.length; j++) {
            Integer i = seen.get(target - nums[j]);
            if (i != null) return new int[]{i, j};
            seen.put(nums[j], j);                           // put after the lookup: a number cannot pair with itself
        }
        return new int[0];
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[0, 1]", () -> Arrays.toString(twoSum(new int[]{2, 7, 11, 15}, 9)));
        check("[1, 2]", () -> Arrays.toString(twoSum(new int[]{3, 2, 4}, 6)));
        check("[0, 1]", () -> Arrays.toString(twoSum(new int[]{3, 3}, 6)));      // duplicates
        check("[]", () -> Arrays.toString(twoSum(new int[]{1, 2, 3}, 7)));
        check("[0, 2]", () -> Arrays.toString(twoSum(new int[]{-4, 1, 9}, 5)));
        done();
    }
}
`,
    hints: {
      vi: [
        "Hai vòng lặp lồng nhau cho O(n²). Cái cần tra nhanh là: \"đã gặp số `target - x` chưa, ở index nào?\"",
        "Dùng `Map<Integer, Integer>` từ giá trị sang index.",
        "Tra map **trước**, rồi mới `put` số hiện tại, để không ghép một phần tử với chính nó và vẫn xử lý được hai số bằng nhau.",
      ],
      en: [
        "Two nested loops give O(n²). What you need to look up fast is: \"have I seen `target - x`, and at which index?\"",
        "Use a `Map<Integer, Integer>` from value to index.",
        "Look up **before** you `put` the current number, so an element never pairs with itself and duplicates still work.",
      ],
    },
  },
  {
    id: "valid-parentheses",
    title: { vi: "Dấu ngoặc hợp lệ", en: "Valid parentheses" },
    statement: {
      vi: "Một chuỗi chỉ gồm `()[]{}` là hợp lệ nếu mỗi dấu mở được đóng bởi đúng loại và đúng thứ tự. Viết `isValid` trả về `true`/`false`. Ví dụ: `\"{[()]}\"` → `true`, `\"(]\"` → `false`.",
      en: "A string made only of `()[]{}` is valid if every opening bracket is closed by the same type, in the right order. Write `isValid` returning `true`/`false`. Example: `\"{[()]}\"` → `true`, `\"(]\"` → `false`.",
    },
    level: "easy",
    topic: "linear-structures",
    post: "cau-truc-du-lieu",
    leetcode: 20,
    starter: String.raw`import java.util.*;

public class Main {
    // A string of ()[]{} is valid if every bracket is closed by the same type, in the right order.
    static boolean isValid(String s) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(true, () -> isValid("()[]{}"));
        check(true, () -> isValid("{[()]}"));
        check(false, () -> isValid("(]"));
        check(false, () -> isValid("(("));      // never closed
        check(false, () -> isValid("())"));     // closes more than it opens
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // A string of ()[]{} is valid if every bracket is closed by the same type, in the right order.
    static boolean isValid(String s) {
        Deque<Character> stack = new ArrayDeque<>();        // ArrayDeque, not the legacy Stack class
        for (char c : s.toCharArray()) {
            switch (c) {
                case '(' -> stack.push(')');
                case '[' -> stack.push(']');
                case '{' -> stack.push('}');
                default -> {
                    if (stack.isEmpty() || stack.pop() != c) return false;
                }
            }
        }
        return stack.isEmpty();
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(true, () -> isValid("()[]{}"));
        check(true, () -> isValid("{[()]}"));
        check(false, () -> isValid("(]"));
        check(false, () -> isValid("(("));      // never closed
        check(false, () -> isValid("())"));     // closes more than it opens
        done();
    }
}
`,
    hints: {
      vi: [
        "Dấu mở gần nhất phải được đóng trước tiên: đó là LIFO, tức stack.",
        "Dùng `ArrayDeque` thay cho class `Stack` cũ. Mẹo: gặp dấu mở thì push luôn dấu **đóng** tương ứng.",
        "Gặp dấu đóng mà stack rỗng hoặc đỉnh không khớp thì sai; hết chuỗi mà stack còn phần tử cũng sai.",
      ],
      en: [
        "The most recent opening bracket must be closed first: that is LIFO, so a stack.",
        "Use `ArrayDeque` instead of the legacy `Stack` class. Trick: on an opening bracket, push the matching **closing** one.",
        "A closing bracket with an empty stack or a different top is invalid; leftovers on the stack at the end are invalid too.",
      ],
    },
  },
  {
    id: "group-anagrams",
    title: { vi: "Gom nhóm từ đảo chữ", en: "Group anagrams" },
    statement: {
      vi: "Gom các từ là đảo chữ của nhau (cùng chữ cái, cùng số lần) vào một nhóm. Trong nhóm giữ thứ tự xuất hiện; các nhóm xếp theo vị trí của từ đầu tiên trong nhóm. Ví dụ: `[eat, tea, tan, ate, nat, bat]` → `[[eat, tea, ate], [tan, nat], [bat]]`.",
      en: "Group words that are anagrams of each other (same letters, same counts). Keep input order inside a group, and order groups by the position of their first word. Example: `[eat, tea, tan, ate, nat, bat]` → `[[eat, tea, ate], [tan, nat], [bat]]`.",
    },
    level: "medium",
    topic: "linear-structures",
    post: "java-collections-list-set-map",
    leetcode: 49,
    starter: String.raw`import java.util.*;

public class Main {
    // Group words that are anagrams of each other. Keep words in input order inside a group,
    // and order groups by the position of their first word.
    static List<List<String>> groupAnagrams(String[] words) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[[eat, tea, ate], [tan, nat], [bat]]",
                () -> groupAnagrams(new String[]{"eat", "tea", "tan", "ate", "nat", "bat"}));
        check("[[]]", () -> groupAnagrams(new String[]{""}));
        check("[]", () -> groupAnagrams(new String[]{}));
        check("[[ab, ba], [abc]]", () -> groupAnagrams(new String[]{"ab", "abc", "ba"}));   // same letters, different counts
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Group words that are anagrams of each other. Keep words in input order inside a group,
    // and order groups by the position of their first word.
    static List<List<String>> groupAnagrams(String[] words) {
        Map<String, List<String>> groups = new LinkedHashMap<>();   // keeps first-seen order
        for (String w : words) {
            char[] cs = w.toCharArray();
            Arrays.sort(cs);
            groups.computeIfAbsent(new String(cs), k -> new ArrayList<>()).add(w);
        }
        return new ArrayList<>(groups.values());
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[[eat, tea, ate], [tan, nat], [bat]]",
                () -> groupAnagrams(new String[]{"eat", "tea", "tan", "ate", "nat", "bat"}));
        check("[[]]", () -> groupAnagrams(new String[]{""}));
        check("[]", () -> groupAnagrams(new String[]{}));
        check("[[ab, ba], [abc]]", () -> groupAnagrams(new String[]{"ab", "abc", "ba"}));   // same letters, different counts
        done();
    }
}
`,
    hints: {
      vi: [
        "Cần một \"chữ ký\" giống nhau cho mọi từ cùng nhóm. Sắp xếp các ký tự của từ là một chữ ký tốt.",
        "`map.computeIfAbsent(key, k -> new ArrayList<>()).add(word)` gom nhóm trong một dòng.",
        "Muốn giữ thứ tự nhóm theo lần gặp đầu tiên thì dùng `LinkedHashMap`, không dùng `HashMap`.",
      ],
      en: [
        "You need a \"signature\" that is the same for every word in a group. The word's characters, sorted, work well.",
        "`map.computeIfAbsent(key, k -> new ArrayList<>()).add(word)` groups in one line.",
        "To keep groups in first-seen order, use a `LinkedHashMap`, not a `HashMap`.",
      ],
    },
  },
  {
    id: "top-k-frequent-words",
    title: { vi: "K từ xuất hiện nhiều nhất", en: "Top K frequent words" },
    statement: {
      vi: "Trả về `k` từ xuất hiện nhiều nhất. Từ có số lần lớn hơn đứng trước; bằng nhau thì theo thứ tự bảng chữ cái. Nếu số từ khác nhau ít hơn `k` thì trả về tất cả. Ví dụ: `[i, love, java, i, love, code]`, k = 2 → `[i, love]`.",
      en: "Return the `k` most frequent words. Higher counts come first; ties are broken alphabetically. If there are fewer than `k` distinct words, return them all. Example: `[i, love, java, i, love, code]`, k = 2 → `[i, love]`.",
    },
    level: "medium",
    topic: "linear-structures",
    post: "treemap-comparator-va-iterator",
    leetcode: 692,
    starter: String.raw`import java.util.*;

public class Main {
    // The k most frequent words. Higher count first; equal counts in alphabetical order.
    static List<String> topKWords(String[] words, int k) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[i, love]", () -> topKWords(new String[]{"i", "love", "java", "i", "love", "code"}, 2));
        check("[the, is, sunny, day]",
                () -> topKWords(new String[]{"the", "day", "is", "sunny", "the", "the", "the", "sunny", "is", "is"}, 4));
        check("[a, b]", () -> topKWords(new String[]{"b", "a"}, 2));        // tie: alphabetical
        check("[x]", () -> topKWords(new String[]{"x"}, 3));                // k larger than distinct words
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // The k most frequent words. Higher count first; equal counts in alphabetical order.
    static List<String> topKWords(String[] words, int k) {
        Map<String, Integer> count = new HashMap<>();
        for (String w : words) count.merge(w, 1, Integer::sum);
        Comparator<String> byCountDescThenAlpha =
                Comparator.<String>comparingInt(count::get).reversed().thenComparing(Comparator.naturalOrder());
        List<String> distinct = new ArrayList<>(count.keySet());
        distinct.sort(byCountDescThenAlpha);
        return distinct.subList(0, Math.min(k, distinct.size()));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[i, love]", () -> topKWords(new String[]{"i", "love", "java", "i", "love", "code"}, 2));
        check("[the, is, sunny, day]",
                () -> topKWords(new String[]{"the", "day", "is", "sunny", "the", "the", "the", "sunny", "is", "is"}, 4));
        check("[a, b]", () -> topKWords(new String[]{"b", "a"}, 2));        // tie: alphabetical
        check("[x]", () -> topKWords(new String[]{"x"}, 3));                // k larger than distinct words
        done();
    }
}
`,
    hints: {
      vi: [
        "Đếm bằng `map.merge(word, 1, Integer::sum)`.",
        "Ghép comparator: `Comparator.comparingInt(count::get).reversed().thenComparing(Comparator.naturalOrder())`. Để ý `reversed()` đảo cả chuỗi phía trước nó.",
        "Sắp xếp danh sách từ khác nhau rồi lấy `subList(0, min(k, size))`. Với dữ liệu lớn, heap kích thước k cho O(n log k).",
      ],
      en: [
        "Count with `map.merge(word, 1, Integer::sum)`.",
        "Chain comparators: `Comparator.comparingInt(count::get).reversed().thenComparing(Comparator.naturalOrder())`. Note that `reversed()` flips everything chained before it.",
        "Sort the distinct words and take `subList(0, min(k, size))`. For large inputs a size-k heap gives O(n log k).",
      ],
    },
  },
  {
    id: "lru-cache",
    title: { vi: "LRU cache với LinkedHashMap", en: "LRU cache with LinkedHashMap" },
    statement: {
      vi: "Viết cache có sức chứa cố định. Cả `get` và `put` đều tính là một lần dùng; khi đầy, `put` một key mới sẽ đẩy ra key lâu nhất chưa được dùng. `get` một key không có trả về `-1`. Mỗi thao tác O(1). Ví dụ: capacity 2, `put(1)`, `put(2)`, `get(1)`, `put(3)` → key `2` bị đẩy ra, `get(2)` = `-1`.",
      en: "Build a fixed-capacity cache. Both `get` and `put` count as a use; when full, putting a new key evicts the least recently used one. `get` of a missing key returns `-1`. Every operation is O(1). Example: capacity 2, `put(1)`, `put(2)`, `get(1)`, `put(3)` → key `2` is evicted, `get(2)` = `-1`.",
    },
    level: "medium",
    topic: "linear-structures",
    post: "java-collections-ben-trong-jdk",
    leetcode: 146,
    starter: String.raw`import java.util.*;

public class Main {
    // Fixed-capacity cache. get() and put() both count as a use; when full, put() evicts the
    // least recently used key. get() of a missing key returns -1. Target O(1) per operation.
    static class LRUCache {
        // TODO: fields (hint: LinkedHashMap has an access-order mode)

        LRUCache(int capacity) {
            // TODO: initialise your fields
        }

        int get(int key) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }

        void put(int key, int value) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, -1, -1, 3, 4]", () -> {
            LRUCache c = new LRUCache(2);
            c.put(1, 1); c.put(2, 2);
            int a = c.get(1);          // 1 is now most recent
            c.put(3, 3);               // evicts 2
            int b = c.get(2);
            c.put(4, 4);               // evicts 1
            return List.of(a, b, c.get(1), c.get(3), c.get(4));
        });
        check("[10, -1]", () -> {
            LRUCache c = new LRUCache(1);
            c.put(1, 10);
            int a = c.get(1);
            c.put(2, 20);
            return List.of(a, c.get(1));
        });
        check("[-1, 22, 3]", () -> {
            LRUCache c = new LRUCache(2);
            c.put(1, 1); c.put(2, 2);
            c.put(2, 22);              // update counts as a use: 1 becomes the eldest
            c.put(3, 3);
            return List.of(c.get(1), c.get(2), c.get(3));
        });
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Fixed-capacity cache. get() and put() both count as a use; when full, put() evicts the
    // least recently used key. get() of a missing key returns -1. Target O(1) per operation.
    static class LRUCache {
        private final Map<Integer, Integer> map;

        LRUCache(int capacity) {
            map = new LinkedHashMap<>(16, 0.75f, true) {        // accessOrder = true
                @Override
                protected boolean removeEldestEntry(Map.Entry<Integer, Integer> eldest) {
                    return size() > capacity;
                }
            };
        }

        int get(int key) {
            return map.getOrDefault(key, -1);   // getOrDefault on a LinkedHashMap also moves the entry
        }

        void put(int key, int value) {
            map.put(key, value);
        }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, -1, -1, 3, 4]", () -> {
            LRUCache c = new LRUCache(2);
            c.put(1, 1); c.put(2, 2);
            int a = c.get(1);          // 1 is now most recent
            c.put(3, 3);               // evicts 2
            int b = c.get(2);
            c.put(4, 4);               // evicts 1
            return List.of(a, b, c.get(1), c.get(3), c.get(4));
        });
        check("[10, -1]", () -> {
            LRUCache c = new LRUCache(1);
            c.put(1, 10);
            int a = c.get(1);
            c.put(2, 20);
            return List.of(a, c.get(1));
        });
        check("[-1, 22, 3]", () -> {
            LRUCache c = new LRUCache(2);
            c.put(1, 1); c.put(2, 2);
            c.put(2, 22);              // update counts as a use: 1 becomes the eldest
            c.put(3, 3);
            return List.of(c.get(1), c.get(2), c.get(3));
        });
        done();
    }
}
`,
    hints: {
      vi: [
        "`LinkedHashMap` có constructor `(initialCapacity, loadFactor, accessOrder)`; với `accessOrder = true`, mỗi lần `get`/`put` sẽ đưa entry về cuối.",
        "Override `removeEldestEntry` và trả `size() > capacity` để map tự xoá entry cũ nhất sau mỗi lần thêm.",
        "Phỏng vấn có thể bắt tự viết: `HashMap<key, node>` cộng một doubly linked list với hai sentinel node đầu và cuối.",
      ],
      en: [
        "`LinkedHashMap` has a `(initialCapacity, loadFactor, accessOrder)` constructor; with `accessOrder = true`, every `get`/`put` moves the entry to the end.",
        "Override `removeEldestEntry` and return `size() > capacity` so the map drops the eldest entry after each insert.",
        "An interviewer may ask you to build it by hand: a `HashMap<key, node>` plus a doubly linked list with head and tail sentinel nodes.",
      ],
    },
  },
  {
    id: "binary-search",
    title: { vi: "Tìm kiếm nhị phân", en: "Binary search" },
    statement: {
      vi: "Mảng đã sắp xếp tăng dần, các giá trị khác nhau. Trả về index của `target`, hoặc `-1` nếu không có, trong O(log n). Ví dụ: `[-1, 0, 3, 5, 9, 12]`, target `9` → `4`.",
      en: "The array is sorted ascending with distinct values. Return the index of `target`, or `-1` if it is absent, in O(log n). Example: `[-1, 0, 3, 5, 9, 12]`, target `9` → `4`.",
    },
    level: "easy",
    topic: "sorting-searching",
    post: "de-quy-va-tim-kiem-nhi-phan",
    leetcode: 704,
    starter: String.raw`import java.util.*;

public class Main {
    // nums is sorted ascending with distinct values. Return the index of target, or -1. O(log n).
    static int search(int[] nums, int target) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> search(new int[]{-1, 0, 3, 5, 9, 12}, 9));
        check(-1, () -> search(new int[]{-1, 0, 3, 5, 9, 12}, 2));
        check(-1, () -> search(new int[]{}, 1));
        check(0, () -> search(new int[]{5}, 5));
        check(5, () -> search(new int[]{1, 2, 3, 4, 5, 6}, 6));   // last element
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // nums is sorted ascending with distinct values. Return the index of target, or -1. O(log n).
    static int search(int[] nums, int target) {
        int lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
            int mid = (lo + hi) >>> 1;                 // no overflow, unlike (lo + hi) / 2
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1; else hi = mid - 1;
        }
        return -1;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> search(new int[]{-1, 0, 3, 5, 9, 12}, 9));
        check(-1, () -> search(new int[]{-1, 0, 3, 5, 9, 12}, 2));
        check(-1, () -> search(new int[]{}, 1));
        check(0, () -> search(new int[]{5}, 5));
        check(5, () -> search(new int[]{1, 2, 3, 4, 5, 6}, 6));   // last element
        done();
    }
}
`,
    hints: {
      vi: [
        "Giữ khoảng `[lo, hi]` có thể chứa đáp án; mỗi bước so với phần tử giữa rồi bỏ một nửa.",
        "Tính giữa bằng `(lo + hi) >>> 1` hoặc `lo + (hi - lo) / 2` để tránh tràn `int`.",
        "Với khoảng đóng `[lo, hi]` thì điều kiện lặp là `lo <= hi` và cập nhật `mid + 1` / `mid - 1`; lệch một chỗ là lặp vô hạn hoặc bỏ sót.",
      ],
      en: [
        "Keep a range `[lo, hi]` that may still contain the answer; each step compares with the middle and drops half.",
        "Compute the middle as `(lo + hi) >>> 1` or `lo + (hi - lo) / 2` to avoid `int` overflow.",
        "With a closed range `[lo, hi]` the loop condition is `lo <= hi` and the updates are `mid + 1` / `mid - 1`; mixing conventions loops forever or misses elements.",
      ],
    },
  },
  {
    id: "merge-intervals",
    title: { vi: "Gộp các khoảng chồng nhau", en: "Merge intervals" },
    statement: {
      vi: "Cho danh sách khoảng `[start, end]`, gộp mọi khoảng chồng lên nhau (chạm nhau như `[1,4]` và `[4,5]` cũng gộp). Trả về kết quả sắp theo `start`. Input có thể chưa sắp xếp. Ví dụ: `[[1,3],[2,6],[8,10],[15,18]]` → `[[1,6],[8,10],[15,18]]`.",
      en: "Given a list of `[start, end]` intervals, merge every pair that overlaps (touching ones such as `[1,4]` and `[4,5]` merge too). Return the result sorted by `start`. The input may be unsorted. Example: `[[1,3],[2,6],[8,10],[15,18]]` → `[[1,6],[8,10],[15,18]]`.",
    },
    level: "medium",
    topic: "sorting-searching",
    post: "thuat-toan-co-ban-phan-2",
    leetcode: 56,
    starter: String.raw`import java.util.*;

public class Main {
    // Merge all overlapping [start, end] intervals (touching ones like [1,4] and [4,5] merge too).
    // Return them sorted by start.
    static int[][] merge(int[][] intervals) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static String show(int[][] xs) { return Arrays.deepToString(xs); }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[[1, 6], [8, 10], [15, 18]]", () -> show(merge(new int[][]{{1, 3}, {2, 6}, {8, 10}, {15, 18}})));
        check("[[1, 5]]", () -> show(merge(new int[][]{{1, 4}, {4, 5}})));
        check("[[0, 4]]", () -> show(merge(new int[][]{{1, 4}, {0, 4}})));        // unsorted input
        check("[[1, 10]]", () -> show(merge(new int[][]{{1, 10}, {2, 3}, {4, 5}})));  // contained intervals
        check("[]", () -> show(merge(new int[][]{})));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Merge all overlapping [start, end] intervals (touching ones like [1,4] and [4,5] merge too).
    // Return them sorted by start.
    static int[][] merge(int[][] intervals) {
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, Comparator.comparingInt(a -> a[0]));
        List<int[]> out = new ArrayList<>();
        for (int[] cur : sorted) {
            int[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && cur[0] <= last[1]) last[1] = Math.max(last[1], cur[1]);   // extend
            else out.add(new int[]{cur[0], cur[1]});
        }
        return out.toArray(new int[0][]);
    }

    static String show(int[][] xs) { return Arrays.deepToString(xs); }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[[1, 6], [8, 10], [15, 18]]", () -> show(merge(new int[][]{{1, 3}, {2, 6}, {8, 10}, {15, 18}})));
        check("[[1, 5]]", () -> show(merge(new int[][]{{1, 4}, {4, 5}})));
        check("[[0, 4]]", () -> show(merge(new int[][]{{1, 4}, {0, 4}})));        // unsorted input
        check("[[1, 10]]", () -> show(merge(new int[][]{{1, 10}, {2, 3}, {4, 5}})));  // contained intervals
        check("[]", () -> show(merge(new int[][]{})));
        done();
    }
}
`,
    hints: {
      vi: [
        "Sau khi sắp theo `start`, các khoảng chồng nhau luôn đứng cạnh nhau.",
        "`Arrays.sort(a, Comparator.comparingInt(x -> x[0]))`, rồi duyệt và so mỗi khoảng với khoảng cuối cùng đã đưa vào kết quả.",
        "Khi gộp, `end` mới là `max` của hai `end`, vì khoảng sau có thể nằm gọn trong khoảng trước.",
      ],
      en: [
        "Once sorted by `start`, overlapping intervals always sit next to each other.",
        "`Arrays.sort(a, Comparator.comparingInt(x -> x[0]))`, then walk the list comparing each interval with the last one in the output.",
        "When merging, the new `end` is the `max` of both ends, because the later interval may lie entirely inside the earlier one.",
      ],
    },
  },
  {
    id: "inorder-traversal",
    title: { vi: "Duyệt inorder không đệ quy", en: "Iterative inorder traversal" },
    statement: {
      vi: "Trả về giá trị các node theo thứ tự inorder (trái, node, phải) mà không dùng đệ quy. Với BST, kết quả là dãy tăng dần. Ví dụ: cây `4(2(1,3), 6(5,7))` → `[1, 2, 3, 4, 5, 6, 7]`.",
      en: "Return the node values in inorder (left, node, right) without recursion. For a BST the result is sorted ascending. Example: the tree `4(2(1,3), 6(5,7))` → `[1, 2, 3, 4, 5, 6, 7]`.",
    },
    level: "easy",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 94,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Return the values of the tree in inorder (left, node, right), without recursion.
    static List<Integer> inorder(TreeNode root) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, 2, 3, 4, 5, 6, 7]", () -> inorder(sample()));
        check("[]", () -> inorder(null));
        check("[1, 2, 3]", () -> inorder(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
        check("[3, 2, 1]", () -> inorder(new TreeNode(1, new TreeNode(2, new TreeNode(3), null), null)));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Return the values of the tree in inorder (left, node, right), without recursion.
    static List<Integer> inorder(TreeNode root) {
        List<Integer> out = new ArrayList<>();
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode cur = root;
        while (cur != null || !stack.isEmpty()) {
            while (cur != null) {          // go as far left as possible
                stack.push(cur);
                cur = cur.left;
            }
            cur = stack.pop();             // leftmost unvisited node
            out.add(cur.val);
            cur = cur.right;               // then its right subtree
        }
        return out;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, 2, 3, 4, 5, 6, 7]", () -> inorder(sample()));
        check("[]", () -> inorder(null));
        check("[1, 2, 3]", () -> inorder(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
        check("[3, 2, 1]", () -> inorder(new TreeNode(1, new TreeNode(2, new TreeNode(3), null), null)));
        done();
    }
}
`,
    hints: {
      vi: [
        "Đệ quy dùng call stack ngầm; ở đây bạn tự giữ một `Deque<TreeNode>`.",
        "Từ node hiện tại, đi sang trái hết mức và push từng node vào stack.",
        "Pop một node, ghi giá trị, rồi chuyển sang cây con phải của nó và lặp lại.",
      ],
      en: [
        "Recursion uses the call stack implicitly; here you keep your own `Deque<TreeNode>`.",
        "From the current node, go left as far as possible, pushing every node.",
        "Pop a node, record its value, then move to its right subtree and repeat.",
      ],
    },
  },
  {
    id: "preorder-iterative",
    title: { vi: "Duyệt preorder bằng stack", en: "Iterative preorder traversal" },
    statement: {
      vi: "Trả về giá trị các node theo thứ tự preorder (node, trái, phải) dùng stack tường minh. Ví dụ: cây `4(2(1,3), 6(5,7))` → `[4, 2, 1, 3, 6, 5, 7]`.",
      en: "Return the node values in preorder (node, left, right) using an explicit stack. Example: the tree `4(2(1,3), 6(5,7))` → `[4, 2, 1, 3, 6, 5, 7]`.",
    },
    level: "easy",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 144,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Return the values in preorder (node, left, right) using an explicit stack.
    static List<Integer> preorder(TreeNode root) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[4, 2, 1, 3, 6, 5, 7]", () -> preorder(sample()));
        check("[]", () -> preorder(null));
        check("[1, 2, 3]", () -> preorder(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Return the values in preorder (node, left, right) using an explicit stack.
    static List<Integer> preorder(TreeNode root) {
        List<Integer> out = new ArrayList<>();
        if (root == null) return out;
        Deque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            out.add(node.val);
            if (node.right != null) stack.push(node.right); // right first so left pops first
            if (node.left != null) stack.push(node.left);
        }
        return out;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[4, 2, 1, 3, 6, 5, 7]", () -> preorder(sample()));
        check("[]", () -> preorder(null));
        check("[1, 2, 3]", () -> preorder(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
        done();
    }
}
`,
    hints: {
      vi: [
        "Push root; mỗi vòng pop một node và ghi giá trị ngay.",
        "Stack là LIFO, nên push con **phải** trước rồi mới push con trái để con trái được xử lý trước.",
      ],
      en: [
        "Push the root; each round pop one node and record it right away.",
        "A stack is LIFO, so push the **right** child before the left one so the left child is handled first.",
      ],
    },
  },
  {
    id: "max-depth",
    title: { vi: "Độ sâu lớn nhất của cây", en: "Maximum depth of a binary tree" },
    statement: {
      vi: "Trả về số node trên đường dài nhất từ root xuống một lá. Cây rỗng có độ sâu 0. Ví dụ: cây `4(2(1,3), 6(5,7))` → `3`.",
      en: "Return the number of nodes on the longest path from the root down to a leaf. An empty tree has depth 0. Example: the tree `4(2(1,3), 6(5,7))` → `3`.",
    },
    level: "easy",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 104,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Number of nodes on the longest root-to-leaf path. An empty tree has depth 0.
    static int maxDepth(TreeNode root) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> maxDepth(sample()));
        check(0, () -> maxDepth(null));
        check(1, () -> maxDepth(new TreeNode(1)));
        check(3, () -> maxDepth(new TreeNode(1, null, new TreeNode(2, new TreeNode(3), null))));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Number of nodes on the longest root-to-leaf path. An empty tree has depth 0.
    static int maxDepth(TreeNode root) {
        if (root == null) return 0;
        return 1 + Math.max(maxDepth(root.left), maxDepth(root.right));
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> maxDepth(sample()));
        check(0, () -> maxDepth(null));
        check(1, () -> maxDepth(new TreeNode(1)));
        check(3, () -> maxDepth(new TreeNode(1, null, new TreeNode(2, new TreeNode(3), null))));
        done();
    }
}
`,
    hints: {
      vi: [
        "Độ sâu của một cây = 1 + độ sâu lớn hơn trong hai cây con.",
        "Trường hợp dừng là `null` trả về 0. Cũng có thể làm bằng BFS và đếm số tầng.",
      ],
      en: [
        "The depth of a tree is 1 + the larger depth of its two subtrees.",
        "The base case is `null` → 0. BFS counting levels also works.",
      ],
    },
  },
  {
    id: "diameter-of-tree",
    title: { vi: "Đường kính của cây nhị phân", en: "Diameter of a binary tree" },
    statement: {
      vi: "Trả về độ dài (tính bằng số cạnh) của đường đi dài nhất giữa hai node bất kỳ. Đường đó không nhất thiết đi qua root. Ví dụ: cây `4(2(1,3), 6(5,7))` → `4` (từ 1 lên 4 rồi xuống 7).",
      en: "Return the length (in edges) of the longest path between any two nodes. The path does not have to pass through the root. Example: the tree `4(2(1,3), 6(5,7))` → `4` (from 1 up to 4 and down to 7).",
    },
    level: "easy",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 543,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Length (in edges) of the longest path between any two nodes.
    static int diameter(TreeNode root) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> diameter(sample()));
        check(0, () -> diameter(new TreeNode(1)));
        check(0, () -> diameter(null));
        // the longest path (4-3-2-5-6) does not pass through the root 1
        check(4, () -> diameter(new TreeNode(1, new TreeNode(2, new TreeNode(3, new TreeNode(4), null),
                                                               new TreeNode(5, null, new TreeNode(6))), null)));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Length (in edges) of the longest path between any two nodes.
    static int diameter(TreeNode root) {
        int[] best = {0};
        height(root, best);
        return best[0];
    }
    private static int height(TreeNode node, int[] best) {
        if (node == null) return 0;
        int l = height(node.left, best);
        int r = height(node.right, best);
        best[0] = Math.max(best[0], l + r);   // longest path through this node
        return 1 + Math.max(l, r);
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> diameter(sample()));
        check(0, () -> diameter(new TreeNode(1)));
        check(0, () -> diameter(null));
        // the longest path (4-3-2-5-6) does not pass through the root 1
        check(4, () -> diameter(new TreeNode(1, new TreeNode(2, new TreeNode(3, new TreeNode(4), null),
                                                               new TreeNode(5, null, new TreeNode(6))), null)));
        done();
    }
}
`,
    hints: {
      vi: [
        "Đường dài nhất \"đi qua\" một node có độ dài = chiều cao cây con trái + chiều cao cây con phải.",
        "Viết hàm tính chiều cao, và trong lúc tính thì cập nhật một biến `best` dùng chung (ví dụ mảng `int[1]`).",
        "Cách gọi `height` riêng cho từng node là O(n²); gộp hai việc vào một lần duyệt cho O(n).",
      ],
      en: [
        "The longest path that \"bends\" at a node has length = left subtree height + right subtree height.",
        "Write a height function and update a shared `best` (for example an `int[1]`) while computing it.",
        "Calling `height` separately for every node is O(n²); doing both in one traversal is O(n).",
      ],
    },
  },
  {
    id: "last-stone-weight",
    title: { vi: "Đập đá: viên cuối cùng", en: "Last stone weight" },
    statement: {
      vi: "Mỗi lượt lấy hai viên nặng nhất `y >= x` đập vào nhau: bằng nhau thì cả hai biến mất, khác thì còn lại viên nặng `y - x`. Trả về trọng lượng viên cuối cùng, hoặc 0 nếu không còn viên nào. Ví dụ: `[2, 7, 4, 1, 8, 1]` → `1`.",
      en: "Each turn take the two heaviest stones `y >= x` and smash them: if equal both disappear, otherwise one stone of weight `y - x` remains. Return the weight of the last stone, or 0 if none is left. Example: `[2, 7, 4, 1, 8, 1]` → `1`.",
    },
    level: "easy",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 1046,
    starter: String.raw`import java.util.*;

public class Main {
    // Repeatedly smash the two heaviest stones; return the weight of the last one left (0 if none).
    static int lastStoneWeight(int[] stones) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> lastStoneWeight(new int[]{2, 7, 4, 1, 8, 1}));
        check(0, () -> lastStoneWeight(new int[]{3, 3}));
        check(5, () -> lastStoneWeight(new int[]{5}));
        check(1, () -> lastStoneWeight(new int[]{10, 4, 5}));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Repeatedly smash the two heaviest stones; return the weight of the last one left (0 if none).
    static int lastStoneWeight(int[] stones) {
        PriorityQueue<Integer> maxHeap = new PriorityQueue<>(Collections.reverseOrder());
        for (int s : stones) maxHeap.offer(s);
        while (maxHeap.size() > 1) {
            int y = maxHeap.poll(), x = maxHeap.poll();
            if (y != x) maxHeap.offer(y - x);
        }
        return maxHeap.isEmpty() ? 0 : maxHeap.peek();
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> lastStoneWeight(new int[]{2, 7, 4, 1, 8, 1}));
        check(0, () -> lastStoneWeight(new int[]{3, 3}));
        check(5, () -> lastStoneWeight(new int[]{5}));
        check(1, () -> lastStoneWeight(new int[]{10, 4, 5}));
        done();
    }
}
`,
    hints: {
      vi: [
        "Cần lấy phần tử lớn nhất nhiều lần, trong khi vẫn thêm phần tử mới: đó là việc của max-heap.",
        "`new PriorityQueue<>(Collections.reverseOrder())` cho max-heap; lặp khi heap còn ít nhất 2 phần tử.",
      ],
      en: [
        "You repeatedly need the largest element while new ones are added: that is a max-heap's job.",
        "`new PriorityQueue<>(Collections.reverseOrder())` gives a max-heap; loop while it holds at least 2 stones.",
      ],
    },
  },
  {
    id: "level-order",
    title: { vi: "Duyệt cây theo từng tầng", en: "Level order traversal" },
    statement: {
      vi: "Trả về giá trị các node gom theo tầng, từ trên xuống, trong mỗi tầng từ trái sang phải. Ví dụ: cây `4(2(1,3), 6(5,7))` → `[[4], [2, 6], [1, 3, 5, 7]]`.",
      en: "Return the node values grouped by level, top to bottom, left to right inside each level. Example: the tree `4(2(1,3), 6(5,7))` → `[[4], [2, 6], [1, 3, 5, 7]]`.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 102,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Values grouped by level, top to bottom, left to right inside a level.
    static List<List<Integer>> levelOrder(TreeNode root) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[[4], [2, 6], [1, 3, 5, 7]]", () -> levelOrder(sample()));
        check("[]", () -> levelOrder(null));
        check("[[1], [2], [3]]", () -> levelOrder(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
        check("[[1], [2, 3], [4]]", () -> levelOrder(new TreeNode(1, new TreeNode(2), new TreeNode(3, new TreeNode(4), null))));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Values grouped by level, top to bottom, left to right inside a level.
    static List<List<Integer>> levelOrder(TreeNode root) {
        List<List<Integer>> levels = new ArrayList<>();
        if (root == null) return levels;
        Queue<TreeNode> queue = new ArrayDeque<>();
        queue.offer(root);
        while (!queue.isEmpty()) {
            int size = queue.size();               // nodes on the current level
            List<Integer> level = new ArrayList<>(size);
            for (int i = 0; i < size; i++) {
                TreeNode node = queue.poll();
                level.add(node.val);
                if (node.left != null) queue.offer(node.left);
                if (node.right != null) queue.offer(node.right);
            }
            levels.add(level);
        }
        return levels;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[[4], [2, 6], [1, 3, 5, 7]]", () -> levelOrder(sample()));
        check("[]", () -> levelOrder(null));
        check("[[1], [2], [3]]", () -> levelOrder(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
        check("[[1], [2, 3], [4]]", () -> levelOrder(new TreeNode(1, new TreeNode(2), new TreeNode(3, new TreeNode(4), null))));
        done();
    }
}
`,
    hints: {
      vi: [
        "Duyệt theo tầng là BFS, dùng `Queue` (ví dụ `ArrayDeque`).",
        "Ở đầu mỗi vòng, `queue.size()` chính là số node của tầng hiện tại; poll đúng chừng đó node rồi mới sang tầng sau.",
      ],
      en: [
        "Level by level means BFS with a `Queue` (for example `ArrayDeque`).",
        "At the start of each round, `queue.size()` is exactly the number of nodes on the current level; poll that many before moving on.",
      ],
    },
  },
  {
    id: "valid-bst",
    title: { vi: "Kiểm tra cây nhị phân tìm kiếm", en: "Validate a binary search tree" },
    statement: {
      vi: "Trả về `true` nếu mọi node lớn hơn hẳn **mọi** node trong cây con trái và nhỏ hơn hẳn **mọi** node trong cây con phải (không cho phép trùng). Chỉ so cha với con là chưa đủ. Ví dụ: `5(4, 6(3, 7))` → `false`, vì 3 nằm bên phải của 5.",
      en: "Return `true` if every node is strictly greater than **all** nodes in its left subtree and strictly smaller than **all** nodes in its right subtree (no duplicates). Comparing a parent with its children is not enough. Example: `5(4, 6(3, 7))` → `false`, because 3 sits to the right of 5.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 98,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // True if every node is strictly greater than all of its left subtree and smaller than all of its right subtree.
    static boolean isValidBST(TreeNode root) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(true, () -> isValidBST(sample()));
        // 3 sits in the right subtree of 5: each parent-child pair looks fine, but it is not a BST
        check(false, () -> isValidBST(new TreeNode(5, new TreeNode(4), new TreeNode(6, new TreeNode(3), new TreeNode(7)))));
        check(false, () -> isValidBST(new TreeNode(2, new TreeNode(2), null)));   // duplicates are not allowed
        check(true, () -> isValidBST(new TreeNode(Integer.MAX_VALUE, new TreeNode(Integer.MIN_VALUE), null)));
        check(true, () -> isValidBST(null));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // True if every node is strictly greater than all of its left subtree and smaller than all of its right subtree.
    static boolean isValidBST(TreeNode root) {
        return valid(root, Long.MIN_VALUE, Long.MAX_VALUE);
    }
    private static boolean valid(TreeNode node, long low, long high) {
        if (node == null) return true;
        if (node.val <= low || node.val >= high) return false;
        return valid(node.left, low, node.val) && valid(node.right, node.val, high);
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(true, () -> isValidBST(sample()));
        // 3 sits in the right subtree of 5: each parent-child pair looks fine, but it is not a BST
        check(false, () -> isValidBST(new TreeNode(5, new TreeNode(4), new TreeNode(6, new TreeNode(3), new TreeNode(7)))));
        check(false, () -> isValidBST(new TreeNode(2, new TreeNode(2), null)));   // duplicates are not allowed
        check(true, () -> isValidBST(new TreeNode(Integer.MAX_VALUE, new TreeNode(Integer.MIN_VALUE), null)));
        check(true, () -> isValidBST(null));
        done();
    }
}
`,
    hints: {
      vi: [
        "Mỗi node phải nằm trong một khoảng `(low, high)` được thu hẹp dần khi đi xuống.",
        "Đi sang trái thì `high = node.val`; đi sang phải thì `low = node.val`.",
        "Dùng `long` cho hai biên (hoặc `Integer` có thể null) để node bằng `Integer.MIN_VALUE`/`MAX_VALUE` vẫn hợp lệ. Cách khác: duyệt inorder và kiểm tra dãy tăng hẳn.",
      ],
      en: [
        "Every node must lie inside a range `(low, high)` that narrows as you go down.",
        "Going left sets `high = node.val`; going right sets `low = node.val`.",
        "Use `long` bounds (or nullable `Integer`) so nodes equal to `Integer.MIN_VALUE`/`MAX_VALUE` still pass. Alternative: an inorder walk must be strictly increasing.",
      ],
    },
  },
  {
    id: "lca-binary-tree",
    title: { vi: "Tổ tiên chung thấp nhất (cây nhị phân)", en: "Lowest common ancestor of a binary tree" },
    statement: {
      vi: "Cho hai node `p` và `q` có trong cây (cây thường, không phải BST), trả về node thấp nhất nhận cả hai làm hậu duệ; một node được tính là hậu duệ của chính nó. Ví dụ: trong cây `4(2(1,3), 6(5,7))`, LCA của 1 và 7 là `4`, của 2 và 3 là `2`.",
      en: "Given two nodes `p` and `q` that exist in the tree (a plain binary tree, not a BST), return the lowest node that has both as descendants; a node counts as its own descendant. Example: in the tree `4(2(1,3), 6(5,7))`, the LCA of 1 and 7 is `4`, of 2 and 3 is `2`.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 236,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Lowest node that has both p and q as descendants (a node counts as its own descendant).
    static TreeNode lca(TreeNode root, TreeNode p, TreeNode q) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        TreeNode root = sample();
        TreeNode n1 = root.left.left, n3 = root.left.right, n5 = root.right.left, n7 = root.right.right;
        check(2, () -> lca(root, n1, n3).val);
        check(4, () -> lca(root, n1, n7).val);
        check(2, () -> lca(root, root.left, n3).val);   // one node is the ancestor of the other
        check(6, () -> lca(root, n5, n7).val);
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Lowest node that has both p and q as descendants (a node counts as its own descendant).
    static TreeNode lca(TreeNode root, TreeNode p, TreeNode q) {
        if (root == null || root == p || root == q) return root;
        TreeNode left = lca(root.left, p, q);
        TreeNode right = lca(root.right, p, q);
        if (left != null && right != null) return root; // p and q on different sides
        return left != null ? left : right;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        TreeNode root = sample();
        TreeNode n1 = root.left.left, n3 = root.left.right, n5 = root.right.left, n7 = root.right.right;
        check(2, () -> lca(root, n1, n3).val);
        check(4, () -> lca(root, n1, n7).val);
        check(2, () -> lca(root, root.left, n3).val);   // one node is the ancestor of the other
        check(6, () -> lca(root, n5, n7).val);
        done();
    }
}
`,
    hints: {
      vi: [
        "Đệ quy: nếu node hiện tại là `null`, `p` hoặc `q` thì trả về chính nó.",
        "Gọi cho hai cây con. Nếu cả hai bên đều trả về khác `null` thì `p` và `q` nằm hai phía: node hiện tại là đáp án.",
        "Nếu chỉ một bên khác `null`, chuyển kết quả của bên đó lên trên.",
      ],
      en: [
        "Recursion: if the current node is `null`, `p` or `q`, return it.",
        "Recurse into both subtrees. If both sides return non-null, `p` and `q` are on different sides and the current node is the answer.",
        "If only one side is non-null, pass that result upwards.",
      ],
    },
  },
  {
    id: "lca-bst",
    title: { vi: "Tổ tiên chung thấp nhất trong BST", en: "Lowest common ancestor of a BST" },
    statement: {
      vi: "Cùng câu hỏi LCA, nhưng cây là BST và `p`, `q` là giá trị có trong cây. Hãy tận dụng thứ tự của BST để làm trong O(h), không cần đệ quy. Ví dụ: trong `4(2(1,3), 6(5,7))`, LCA của 5 và 7 là `6`.",
      en: "Same LCA question, but the tree is a BST and `p`, `q` are values present in it. Use the BST ordering to do it in O(h), without recursion. Example: in `4(2(1,3), 6(5,7))`, the LCA of 5 and 7 is `6`.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 235,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Same question as LCA, but the tree is a BST and p, q are values that exist in it. Aim for O(h), no recursion needed.
    static TreeNode lcaBST(TreeNode root, int p, int q) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(6, () -> lcaBST(sample(), 5, 7).val);
        check(4, () -> lcaBST(sample(), 1, 7).val);
        check(2, () -> lcaBST(sample(), 2, 3).val);
        check(4, () -> lcaBST(sample(), 4, 5).val);
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // Same question as LCA, but the tree is a BST and p, q are values that exist in it. Aim for O(h), no recursion needed.
    static TreeNode lcaBST(TreeNode root, int p, int q) {
        TreeNode cur = root;
        while (cur != null) {
            if (p < cur.val && q < cur.val) cur = cur.left;
            else if (p > cur.val && q > cur.val) cur = cur.right;
            else return cur;                 // split point
        }
        return null;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(6, () -> lcaBST(sample(), 5, 7).val);
        check(4, () -> lcaBST(sample(), 1, 7).val);
        check(2, () -> lcaBST(sample(), 2, 3).val);
        check(4, () -> lcaBST(sample(), 4, 5).val);
        done();
    }
}
`,
    hints: {
      vi: [
        "Nếu cả `p` và `q` đều nhỏ hơn node hiện tại thì LCA nằm bên trái; cả hai lớn hơn thì nằm bên phải.",
        "Lần đầu tiên chúng \"tách\" về hai phía (hoặc một trong hai bằng node hiện tại) chính là đáp án.",
      ],
      en: [
        "If both `p` and `q` are smaller than the current node, the LCA is on the left; if both are larger, it is on the right.",
        "The first node where they split to different sides (or one equals the node) is the answer.",
      ],
    },
  },
  {
    id: "kth-smallest-bst",
    title: { vi: "Phần tử nhỏ thứ k trong BST", en: "Kth smallest element in a BST" },
    statement: {
      vi: "Trả về giá trị nhỏ thứ `k` (đếm từ 1) trong một BST. Dừng ngay khi tìm thấy, không duyệt hết cây. Ví dụ: cây `4(2(1,3), 6(5,7))`, k = 5 → `5`.",
      en: "Return the `k`-th smallest value (counting from 1) in a BST. Stop as soon as you find it instead of walking the whole tree. Example: the tree `4(2(1,3), 6(5,7))`, k = 5 → `5`.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 230,
    starter: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // k-th smallest value in a BST (k starts at 1). Stop as soon as you find it.
    static int kthSmallest(TreeNode root, int k) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> kthSmallest(sample(), 1));
        check(5, () -> kthSmallest(sample(), 5));
        check(7, () -> kthSmallest(sample(), 7));
        check(2, () -> kthSmallest(new TreeNode(3, new TreeNode(1, null, new TreeNode(2)), new TreeNode(4)), 2));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    // k-th smallest value in a BST (k starts at 1). Stop as soon as you find it.
    static int kthSmallest(TreeNode root, int k) {
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode cur = root;
        while (cur != null || !stack.isEmpty()) {
            while (cur != null) { stack.push(cur); cur = cur.left; }
            cur = stack.pop();
            if (--k == 0) return cur.val;      // stop early, no need to visit the rest
            cur = cur.right;
        }
        throw new IllegalArgumentException("k is larger than the tree size");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> kthSmallest(sample(), 1));
        check(5, () -> kthSmallest(sample(), 5));
        check(7, () -> kthSmallest(sample(), 7));
        check(2, () -> kthSmallest(new TreeNode(3, new TreeNode(1, null, new TreeNode(2)), new TreeNode(4)), 2));
        done();
    }
}
`,
    hints: {
      vi: [
        "Duyệt inorder của BST cho dãy tăng dần.",
        "Dùng bản inorder lặp với stack và giảm `k` mỗi lần pop; khi `k` về 0 thì trả về ngay.",
      ],
      en: [
        "An inorder walk of a BST visits values in ascending order.",
        "Use the iterative inorder with a stack and decrement `k` on every pop; return as soon as `k` hits 0.",
      ],
    },
  },
  {
    id: "kth-largest",
    title: { vi: "Phần tử lớn thứ k trong mảng", en: "Kth largest element in an array" },
    statement: {
      vi: "Trả về phần tử lớn thứ `k` theo vị trí sau khi sắp xếp (phần tử trùng vẫn tính). Hãy làm tốt hơn việc sắp xếp cả mảng. Ví dụ: `[3, 2, 1, 5, 6, 4]`, k = 2 → `5`.",
      en: "Return the `k`-th largest element by sorted position (duplicates count). Do better than sorting the whole array. Example: `[3, 2, 1, 5, 6, 4]`, k = 2 → `5`.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 215,
    starter: String.raw`import java.util.*;

public class Main {
    // k-th largest element (by sorted position, duplicates count). Do better than sorting the whole array.
    static int kthLargest(int[] nums, int k) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(5, () -> kthLargest(new int[]{3, 2, 1, 5, 6, 4}, 2));
        check(4, () -> kthLargest(new int[]{3, 2, 3, 1, 2, 4, 5, 5, 6}, 4));
        check(1, () -> kthLargest(new int[]{3, 1, 2}, 3));
        check(-1, () -> kthLargest(new int[]{-1, -2}, 1));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // k-th largest element (by sorted position, duplicates count). Do better than sorting the whole array.
    static int kthLargest(int[] nums, int k) {
        PriorityQueue<Integer> minHeap = new PriorityQueue<>();  // keeps the k largest seen so far
        for (int x : nums) {
            minHeap.offer(x);
            if (minHeap.size() > k) minHeap.poll();              // drop the smallest
        }
        return minHeap.peek();
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(5, () -> kthLargest(new int[]{3, 2, 1, 5, 6, 4}, 2));
        check(4, () -> kthLargest(new int[]{3, 2, 3, 1, 2, 4, 5, 5, 6}, 4));
        check(1, () -> kthLargest(new int[]{3, 1, 2}, 3));
        check(-1, () -> kthLargest(new int[]{-1, -2}, 1));
        done();
    }
}
`,
    hints: {
      vi: [
        "Chỉ cần nhớ `k` phần tử lớn nhất đã gặp.",
        "Dùng **min**-heap kích thước `k`: thêm từng phần tử, khi quá `k` thì bỏ phần tử nhỏ nhất. Đỉnh heap là đáp án. O(n log k).",
      ],
      en: [
        "You only need to remember the `k` largest elements seen so far.",
        "Use a **min**-heap of size `k`: add each element and drop the smallest when it grows past `k`. The top is the answer. O(n log k).",
      ],
    },
  },
  {
    id: "top-k-frequent",
    title: { vi: "K phần tử xuất hiện nhiều nhất", en: "Top K frequent elements" },
    statement: {
      vi: "Trả về `k` giá trị xuất hiện nhiều nhất trong mảng, xếp từ nhiều đến ít. Đề bảo đảm đáp án là duy nhất. Ví dụ: `[1, 1, 1, 2, 2, 3]`, k = 2 → `[1, 2]`.",
      en: "Return the `k` values that appear most often, most frequent first. The tests guarantee a unique answer. Example: `[1, 1, 1, 2, 2, 3]`, k = 2 → `[1, 2]`.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 347,
    starter: String.raw`import java.util.*;

public class Main {
    // The k values that appear most often, most frequent first. Answers are unique in the tests.
    static int[] topKFrequent(int[] nums, int k) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, 2]", () -> Arrays.toString(topKFrequent(new int[]{1, 1, 1, 2, 2, 3}, 2)));
        check("[7]", () -> Arrays.toString(topKFrequent(new int[]{7}, 1)));
        check("[4, 9, 2]", () -> Arrays.toString(topKFrequent(new int[]{4, 4, 4, 4, 9, 9, 9, 2, 2, 5}, 3)));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // The k values that appear most often, most frequent first. Answers are unique in the tests.
    static int[] topKFrequent(int[] nums, int k) {
        Map<Integer, Integer> freq = new HashMap<>();
        for (int x : nums) freq.merge(x, 1, Integer::sum);
        PriorityQueue<Map.Entry<Integer, Integer>> heap =
                new PriorityQueue<>(Map.Entry.comparingByValue());  // min-heap by count
        for (Map.Entry<Integer, Integer> e : freq.entrySet()) {
            heap.offer(e);
            if (heap.size() > k) heap.poll();
        }
        int[] out = new int[heap.size()];
        for (int i = out.length - 1; i >= 0; i--) out[i] = heap.poll().getKey(); // most frequent first
        return out;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, 2]", () -> Arrays.toString(topKFrequent(new int[]{1, 1, 1, 2, 2, 3}, 2)));
        check("[7]", () -> Arrays.toString(topKFrequent(new int[]{7}, 1)));
        check("[4, 9, 2]", () -> Arrays.toString(topKFrequent(new int[]{4, 4, 4, 4, 9, 9, 9, 2, 2, 5}, 3)));
        done();
    }
}
`,
    hints: {
      vi: [
        "Bước một: đếm bằng `HashMap` và `merge`.",
        "Bước hai: min-heap kích thước `k` theo số lần xuất hiện (`Map.Entry.comparingByValue()`).",
        "Heap pop ra từ ít đến nhiều, nên điền mảng kết quả từ cuối về đầu.",
      ],
      en: [
        "Step one: count with a `HashMap` and `merge`.",
        "Step two: a size-`k` min-heap ordered by count (`Map.Entry.comparingByValue()`).",
        "The heap pops from least to most frequent, so fill the result array from the back.",
      ],
    },
  },
  {
    id: "my-calendar",
    title: { vi: "Lịch đặt phòng không trùng giờ", en: "Booking calendar without overlaps" },
    statement: {
      vi: "Mỗi lượt đặt là khoảng nửa mở `[start, end)`. `book` chỉ nhận lượt đặt nếu nó không chồng lên lượt nào đã có, và trả về `true`/`false`. Hai khoảng chạm mép như `[10, 20)` và `[20, 30)` không tính là chồng. Ví dụ: `book(10,20)`, `book(15,25)`, `book(20,30)` → `true, false, true`.",
      en: "Each booking is a half-open range `[start, end)`. `book` accepts it only if it overlaps no existing booking, returning `true`/`false`. Touching ranges such as `[10, 20)` and `[20, 30)` do not overlap. Example: `book(10,20)`, `book(15,25)`, `book(20,30)` → `true, false, true`.",
    },
    level: "medium",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 729,
    starter: String.raw`import java.util.*;

public class Main {
    // Each booking is the half-open range [start, end). book() accepts it only if it overlaps no existing booking.
    static class MyCalendar {
        // TODO: choose a data structure that keeps bookings ordered by start

        boolean book(int start, int end) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    static List<Boolean> run(int[][] requests) {
        MyCalendar cal = new MyCalendar();
        List<Boolean> out = new ArrayList<>();
        for (int[] r : requests) out.add(cal.book(r[0], r[1]));
        return out;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[true, false, true]", () -> run(new int[][]{{10, 20}, {15, 25}, {20, 30}}));   // touching edges is fine
        check("[true, false]", () -> run(new int[][]{{10, 20}, {12, 13}}));                  // fully inside
        check("[true, false]", () -> run(new int[][]{{10, 20}, {5, 15}}));                   // overlaps from the left
        check("[true, true, false]", () -> run(new int[][]{{10, 20}, {30, 40}, {5, 35}}));   // covers both
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Each booking is the half-open range [start, end). book() accepts it only if it overlaps no existing booking.
    static class MyCalendar {
        private final TreeMap<Integer, Integer> bookings = new TreeMap<>(); // start -> end

        boolean book(int start, int end) {
            Map.Entry<Integer, Integer> before = bookings.floorEntry(start);
            if (before != null && before.getValue() > start) return false;  // previous one runs into us
            Integer nextStart = bookings.ceilingKey(start);
            if (nextStart != null && nextStart < end) return false;         // we run into the next one
            bookings.put(start, end);
            return true;
        }
    }

    static List<Boolean> run(int[][] requests) {
        MyCalendar cal = new MyCalendar();
        List<Boolean> out = new ArrayList<>();
        for (int[] r : requests) out.add(cal.book(r[0], r[1]));
        return out;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[true, false, true]", () -> run(new int[][]{{10, 20}, {15, 25}, {20, 30}}));   // touching edges is fine
        check("[true, false]", () -> run(new int[][]{{10, 20}, {12, 13}}));                  // fully inside
        check("[true, false]", () -> run(new int[][]{{10, 20}, {5, 15}}));                   // overlaps from the left
        check("[true, true, false]", () -> run(new int[][]{{10, 20}, {30, 40}, {5, 35}}));   // covers both
        done();
    }
}
`,
    hints: {
      vi: [
        "Duyệt hết các lượt đặt là O(n) mỗi lần. Giữ chúng sắp theo `start` thì chỉ cần nhìn hai hàng xóm.",
        "`TreeMap<start, end>`: `floorEntry(start)` là lượt bắt đầu ngay trước, `ceilingKey(start)` là lượt bắt đầu ngay sau.",
        "Chồng nhau khi lượt trước kết thúc sau `start`, hoặc lượt sau bắt đầu trước `end`.",
      ],
      en: [
        "Scanning all bookings is O(n) per call. Keep them sorted by `start` and only the two neighbours matter.",
        "`TreeMap<start, end>`: `floorEntry(start)` is the booking that starts just before, `ceilingKey(start)` the one that starts just after.",
        "It overlaps if the previous booking ends after `start`, or the next one starts before `end`.",
      ],
    },
  },
  {
    id: "merge-k-sorted-lists",
    title: { vi: "Gộp k danh sách liên kết đã sắp xếp", en: "Merge k sorted lists" },
    statement: {
      vi: "Cho `k` danh sách liên kết đã sắp tăng dần, gộp thành một danh sách sắp tăng dần. Mục tiêu O(N log k), với N là tổng số node. Một số danh sách có thể rỗng (`null`). Ví dụ: `[1,4,5]`, `[1,3,4]`, `[2,6]` → `[1,1,2,3,4,4,5,6]`.",
      en: "Given `k` linked lists, each sorted ascending, merge them into one sorted list. Target O(N log k), where N is the total number of nodes. Some lists may be empty (`null`). Example: `[1,4,5]`, `[1,3,4]`, `[2,6]` → `[1,1,2,3,4,4,5,6]`.",
    },
    level: "hard",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 23,
    starter: String.raw`import java.util.*;

public class Main {
    static class ListNode {
        int val; ListNode next;
        ListNode(int val) { this.val = val; }
    }
    static ListNode list(int... vals) {
        ListNode dummy = new ListNode(0), cur = dummy;
        for (int v : vals) { cur.next = new ListNode(v); cur = cur.next; }
        return dummy.next;
    }
    static List<Integer> toList(ListNode node) {
        List<Integer> out = new ArrayList<>();
        for (; node != null; node = node.next) out.add(node.val);
        return out;
    }

    // Merge k sorted linked lists into one sorted list. Target O(N log k).
    static ListNode mergeKLists(ListNode[] lists) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, 1, 2, 3, 4, 4, 5, 6]", () -> toList(mergeKLists(new ListNode[]{list(1, 4, 5), list(1, 3, 4), list(2, 6)})));
        check("[]", () -> toList(mergeKLists(new ListNode[]{})));
        check("[1, 2]", () -> toList(mergeKLists(new ListNode[]{null, list(1, 2)})));
        check("[-3, 0, 0, 7]", () -> toList(mergeKLists(new ListNode[]{list(0), list(-3, 0), list(7)})));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class ListNode {
        int val; ListNode next;
        ListNode(int val) { this.val = val; }
    }
    static ListNode list(int... vals) {
        ListNode dummy = new ListNode(0), cur = dummy;
        for (int v : vals) { cur.next = new ListNode(v); cur = cur.next; }
        return dummy.next;
    }
    static List<Integer> toList(ListNode node) {
        List<Integer> out = new ArrayList<>();
        for (; node != null; node = node.next) out.add(node.val);
        return out;
    }

    // Merge k sorted linked lists into one sorted list. Target O(N log k).
    static ListNode mergeKLists(ListNode[] lists) {
        PriorityQueue<ListNode> heap = new PriorityQueue<>(Comparator.comparingInt(n -> n.val));
        for (ListNode head : lists) if (head != null) heap.offer(head);
        ListNode dummy = new ListNode(0), tail = dummy;
        while (!heap.isEmpty()) {
            ListNode smallest = heap.poll();
            tail.next = smallest;
            tail = smallest;
            if (smallest.next != null) heap.offer(smallest.next);
        }
        return dummy.next;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1, 1, 2, 3, 4, 4, 5, 6]", () -> toList(mergeKLists(new ListNode[]{list(1, 4, 5), list(1, 3, 4), list(2, 6)})));
        check("[]", () -> toList(mergeKLists(new ListNode[]{})));
        check("[1, 2]", () -> toList(mergeKLists(new ListNode[]{null, list(1, 2)})));
        check("[-3, 0, 0, 7]", () -> toList(mergeKLists(new ListNode[]{list(0), list(-3, 0), list(7)})));
        done();
    }
}
`,
    hints: {
      vi: [
        "Ở mỗi bước, node nhỏ nhất tiếp theo luôn là một trong `k` node đầu danh sách.",
        "Đưa các node đầu (khác `null`) vào min-heap theo `val`; poll node nhỏ nhất, nối vào kết quả, rồi đẩy `node.next` của nó vào heap.",
        "Một dummy node ở đầu giúp khỏi phải xử lý riêng node đầu tiên.",
      ],
      en: [
        "At every step the next smallest node is one of the `k` current list heads.",
        "Put the non-null heads into a min-heap by `val`; poll the smallest, append it, then push its `next`.",
        "A dummy head node saves you from special-casing the first node.",
      ],
    },
  },
  {
    id: "median-finder",
    title: { vi: "Trung vị của dòng dữ liệu", en: "Find the median of a data stream" },
    statement: {
      vi: "Số nguyên đến lần lượt qua `addNum`; `findMedian` trả về trung vị của mọi số đã nhận (số lượng chẵn thì lấy trung bình hai số giữa). Cả hai thao tác phải nhanh hơn việc sắp xếp lại mỗi lần. Ví dụ: thêm 1 → `1.0`, thêm 2 → `1.5`, thêm 3 → `2.0`.",
      en: "Integers arrive one by one through `addNum`; `findMedian` returns the median of everything so far (the average of the two middle values for an even count). Both operations must be faster than re-sorting every time. Example: add 1 → `1.0`, add 2 → `1.5`, add 3 → `2.0`.",
    },
    level: "hard",
    topic: "trees-heaps",
    post: "cay-va-heap-cho-phong-van",
    leetcode: 295,
    starter: String.raw`import java.util.*;

public class Main {
    // addNum adds a number from a stream; findMedian returns the median of everything added so far.
    static class MedianFinder {
        // TODO: fields

        void addNum(int num) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }

        double findMedian() {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    static List<Double> run(int... nums) {
        MedianFinder mf = new MedianFinder();
        List<Double> out = new ArrayList<>();
        for (int x : nums) { mf.addNum(x); out.add(mf.findMedian()); }
        return out;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1.0, 1.5, 2.0]", () -> run(1, 2, 3));
        check("[5.0, 7.5, 5.0, 4.0]", () -> run(5, 10, 1, 3));
        check("[-1.0, -1.5]", () -> run(-1, -2));
        check("[2.147483647E9, 2.147483647E9]", () -> run(Integer.MAX_VALUE, Integer.MAX_VALUE));   // no int overflow
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // addNum adds a number from a stream; findMedian returns the median of everything added so far.
    static class MedianFinder {
        private final PriorityQueue<Integer> low = new PriorityQueue<>(Comparator.reverseOrder()); // max-heap
        private final PriorityQueue<Integer> high = new PriorityQueue<>();                         // min-heap

        void addNum(int num) {
            low.offer(num);
            high.offer(low.poll());              // the largest of the low half moves up
            if (high.size() > low.size()) low.offer(high.poll()); // low may hold one extra
        }

        double findMedian() {
            if (low.size() > high.size()) return low.peek();
            return ((long) low.peek() + high.peek()) / 2.0;
        }
    }

    static List<Double> run(int... nums) {
        MedianFinder mf = new MedianFinder();
        List<Double> out = new ArrayList<>();
        for (int x : nums) { mf.addNum(x); out.add(mf.findMedian()); }
        return out;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[1.0, 1.5, 2.0]", () -> run(1, 2, 3));
        check("[5.0, 7.5, 5.0, 4.0]", () -> run(5, 10, 1, 3));
        check("[-1.0, -1.5]", () -> run(-1, -2));
        check("[2.147483647E9, 2.147483647E9]", () -> run(Integer.MAX_VALUE, Integer.MAX_VALUE));   // no int overflow
        done();
    }
}
`,
    hints: {
      vi: [
        "Chia dữ liệu làm hai nửa: nửa nhỏ trong max-heap, nửa lớn trong min-heap.",
        "Giữ hai heap lệch nhau tối đa một phần tử; trung vị nằm ở đỉnh heap.",
        "Khi cộng hai số giữa, ép sang `long` trước để `Integer.MAX_VALUE + Integer.MAX_VALUE` không tràn.",
      ],
      en: [
        "Split the data in two halves: the low half in a max-heap, the high half in a min-heap.",
        "Keep the sizes within one of each other; the median is at the heap tops.",
        "When adding the two middle values, cast to `long` first so `Integer.MAX_VALUE + Integer.MAX_VALUE` does not overflow.",
      ],
    },
  },
  {
    id: "climbing-stairs",
    title: { vi: "Leo cầu thang", en: "Climbing stairs" },
    statement: {
      vi: "Mỗi bước bạn leo 1 hoặc 2 bậc. Có bao nhiêu cách khác nhau để lên tới bậc `n`? Với `n = 45`, đệ quy thuần quá chậm. Ví dụ: `n = 5` → `8`.",
      en: "Each move climbs 1 or 2 steps. In how many distinct ways can you reach step `n`? At `n = 45` plain recursion is far too slow. Example: `n = 5` → `8`.",
    },
    level: "easy",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 70,
    starter: String.raw`import java.util.*;

public class Main {
    // You climb 1 or 2 steps at a time. In how many distinct ways can you reach step n?
    static int climbStairs(int n) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> climbStairs(1));
        check(2, () -> climbStairs(2));
        check(8, () -> climbStairs(5));
        check(1836311903, () -> climbStairs(45));   // plain recursion is far too slow here
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // You climb 1 or 2 steps at a time. In how many distinct ways can you reach step n?
    static int climbStairs(int n) {
        int prev = 1, cur = 1;                 // ways(0), ways(1)
        for (int i = 2; i <= n; i++) {
            int next = prev + cur;
            prev = cur;
            cur = next;
        }
        return cur;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> climbStairs(1));
        check(2, () -> climbStairs(2));
        check(8, () -> climbStairs(5));
        check(1836311903, () -> climbStairs(45));   // plain recursion is far too slow here
        done();
    }
}
`,
    hints: {
      vi: [
        "Bước cuối cùng là 1 bậc hoặc 2 bậc, nên `ways(n) = ways(n - 1) + ways(n - 2)`.",
        "Chỉ cần nhớ hai giá trị trước đó, không cần cả mảng: O(n) thời gian, O(1) bộ nhớ.",
      ],
      en: [
        "The last move is 1 or 2 steps, so `ways(n) = ways(n - 1) + ways(n - 2)`.",
        "You only need the previous two values, not a whole array: O(n) time, O(1) memory.",
      ],
    },
  },
  {
    id: "house-robber",
    title: { vi: "Chọn tổng lớn nhất không lấy hai phần tử kề nhau", en: "House robber" },
    statement: {
      vi: "Chọn một số phần tử của mảng (số không âm) để tổng lớn nhất, với điều kiện không lấy hai phần tử đứng cạnh nhau. Ví dụ: `[2, 7, 9, 3, 1]` → `12` (2 + 9 + 1).",
      en: "Pick elements of an array (non-negative values) to maximise the sum, never taking two neighbours. Example: `[2, 7, 9, 3, 1]` → `12` (2 + 9 + 1).",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 198,
    starter: String.raw`import java.util.*;

public class Main {
    // Pick values from the array to maximise the sum, never taking two neighbours.
    static int rob(int[] nums) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> rob(new int[]{1, 2, 3, 1}));
        check(12, () -> rob(new int[]{2, 7, 9, 3, 1}));
        check(0, () -> rob(new int[]{}));
        check(4, () -> rob(new int[]{2, 1, 1, 2}));   // skipping two in a row can be best
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Pick values from the array to maximise the sum, never taking two neighbours.
    static int rob(int[] nums) {
        int skip = 0, take = 0;            // best so far if we skipped / took the previous house
        for (int x : nums) {
            int newTake = skip + x;
            skip = Math.max(skip, take);
            take = newTake;
        }
        return Math.max(skip, take);
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> rob(new int[]{1, 2, 3, 1}));
        check(12, () -> rob(new int[]{2, 7, 9, 3, 1}));
        check(0, () -> rob(new int[]{}));
        check(4, () -> rob(new int[]{2, 1, 1, 2}));   // skipping two in a row can be best
        done();
    }
}
`,
    hints: {
      vi: [
        "Với mỗi phần tử chỉ có hai lựa chọn: lấy (thì phần tử trước phải bỏ) hoặc bỏ.",
        "Giữ hai biến: tốt nhất nếu đã **lấy** phần tử trước, và tốt nhất nếu đã **bỏ** nó.",
        "Có lúc bỏ hai phần tử liên tiếp mới tốt nhất, ví dụ `[2, 1, 1, 2]` → 4.",
      ],
      en: [
        "For each element there are two choices: take it (then the previous one must be skipped) or skip it.",
        "Keep two variables: the best total if the previous element was **taken**, and if it was **skipped**.",
        "Sometimes skipping two in a row is best, e.g. `[2, 1, 1, 2]` → 4.",
      ],
    },
  },
  {
    id: "number-of-islands",
    title: { vi: "Đếm số đảo", en: "Number of islands" },
    statement: {
      vi: "Lưới gồm `'1'` (đất) và `'0'` (nước). Một đảo là nhóm ô đất nối nhau theo chiều ngang hoặc dọc (không tính chéo). Đếm số đảo; được phép sửa lưới. Ví dụ: `[\"11000\", \"11000\", \"00100\", \"00011\"]` → `3`.",
      en: "A grid holds `'1'` (land) and `'0'` (water). An island is a group of land cells connected horizontally or vertically (not diagonally). Count the islands; you may modify the grid. Example: `[\"11000\", \"11000\", \"00100\", \"00011\"]` → `3`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 200,
    starter: String.raw`import java.util.*;

public class Main {
    static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    // Count groups of '1' cells connected up/down/left/right. You may modify the grid.
    static int numIslands(char[][] grid) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static char[][] grid(String... rows) {
        char[][] g = new char[rows.length][];
        for (int i = 0; i < rows.length; i++) g[i] = rows[i].toCharArray();
        return g;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> numIslands(grid("11110", "11010", "11000", "00000")));
        check(3, () -> numIslands(grid("11000", "11000", "00100", "00011")));
        check(2, () -> numIslands(grid("10", "01")));   // diagonal cells are two islands
        check(0, () -> numIslands(grid("000")));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    // Count groups of '1' cells connected up/down/left/right. You may modify the grid.
    static int numIslands(char[][] grid) {
        if (grid.length == 0) return 0;
        int rows = grid.length, cols = grid[0].length, count = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] != '1') continue;
                count++;
                Deque<int[]> queue = new ArrayDeque<>();
                queue.offer(new int[]{r, c});
                grid[r][c] = '0';                       // mark when enqueued, not when polled
                while (!queue.isEmpty()) {
                    int[] cell = queue.poll();
                    for (int[] d : DIRS) {
                        int nr = cell[0] + d[0], nc = cell[1] + d[1];
                        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] == '1') {
                            grid[nr][nc] = '0';
                            queue.offer(new int[]{nr, nc});
                        }
                    }
                }
            }
        }
        return count;
    }

    static char[][] grid(String... rows) {
        char[][] g = new char[rows.length][];
        for (int i = 0; i < rows.length; i++) g[i] = rows[i].toCharArray();
        return g;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(1, () -> numIslands(grid("11110", "11010", "11000", "00000")));
        check(3, () -> numIslands(grid("11000", "11000", "00100", "00011")));
        check(2, () -> numIslands(grid("10", "01")));   // diagonal cells are two islands
        check(0, () -> numIslands(grid("000")));
        done();
    }
}
`,
    hints: {
      vi: [
        "Mỗi khi gặp một ô `'1'` chưa thăm là gặp một đảo mới: tăng bộ đếm rồi loang hết đảo đó.",
        "Loang bằng BFS (queue) hoặc DFS, đánh dấu ô đã thăm bằng cách đổi thành `'0'`.",
        "Đánh dấu ngay khi **đưa vào** queue, không phải khi lấy ra, để một ô không bị thêm nhiều lần.",
      ],
      en: [
        "Each unvisited `'1'` you meet starts a new island: bump the counter, then flood the whole island.",
        "Flood with BFS (a queue) or DFS, marking visited cells by turning them into `'0'`.",
        "Mark a cell when you **enqueue** it, not when you dequeue it, so it is never added twice.",
      ],
    },
  },
  {
    id: "rotting-oranges",
    title: { vi: "Cam thối lan dần", en: "Rotting oranges" },
    statement: {
      vi: "Lưới gồm 0 (trống), 1 (cam tươi), 2 (cam thối). Mỗi phút, cam thối làm thối các cam tươi kề bên theo 4 hướng. Trả về số phút đến khi không còn cam tươi, hoặc `-1` nếu có quả không bao giờ bị thối. Ví dụ: `[[2,1,1],[1,1,0],[0,1,1]]` → `4`.",
      en: "A grid holds 0 (empty), 1 (fresh orange) and 2 (rotten orange). Every minute a rotten orange rots its fresh 4-neighbours. Return the minutes until no fresh orange is left, or `-1` if some orange never rots. Example: `[[2,1,1],[1,1,0],[0,1,1]]` → `4`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 994,
    starter: String.raw`import java.util.*;

public class Main {
    static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    // 0 = empty, 1 = fresh, 2 = rotten. Each minute rot spreads to 4-neighbours.
    // Return the minutes until no fresh orange is left, or -1 if that never happens.
    static int orangesRotting(int[][] grid) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> orangesRotting(new int[][]{{2, 1, 1}, {1, 1, 0}, {0, 1, 1}}));
        check(-1, () -> orangesRotting(new int[][]{{2, 1, 1}, {0, 1, 1}, {1, 0, 1}}));
        check(0, () -> orangesRotting(new int[][]{{0, 2}}));
        check(2, () -> orangesRotting(new int[][]{{2, 1, 1, 1, 2}}));   // two sources spread at the same time
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    // 0 = empty, 1 = fresh, 2 = rotten. Each minute rot spreads to 4-neighbours.
    // Return the minutes until no fresh orange is left, or -1 if that never happens.
    static int orangesRotting(int[][] grid) {
        int rows = grid.length, cols = grid[0].length, fresh = 0;
        Deque<int[]> queue = new ArrayDeque<>();
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] == 2) queue.offer(new int[]{r, c});   // every rotten orange is a source
                else if (grid[r][c] == 1) fresh++;
            }
        int minutes = 0;
        while (fresh > 0 && !queue.isEmpty()) {
            for (int size = queue.size(); size > 0; size--) {
                int[] cell = queue.poll();
                for (int[] d : DIRS) {
                    int r = cell[0] + d[0], c = cell[1] + d[1];
                    if (r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c] == 1) {
                        grid[r][c] = 2;
                        fresh--;
                        queue.offer(new int[]{r, c});
                    }
                }
            }
            minutes++;
        }
        return fresh == 0 ? minutes : -1;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> orangesRotting(new int[][]{{2, 1, 1}, {1, 1, 0}, {0, 1, 1}}));
        check(-1, () -> orangesRotting(new int[][]{{2, 1, 1}, {0, 1, 1}, {1, 0, 1}}));
        check(0, () -> orangesRotting(new int[][]{{0, 2}}));
        check(2, () -> orangesRotting(new int[][]{{2, 1, 1, 1, 2}}));   // two sources spread at the same time
        done();
    }
}
`,
    hints: {
      vi: [
        "Mọi quả thối ban đầu cùng lan một lúc: đưa **tất cả** vào queue trước khi BFS (multi-source BFS).",
        "Xử lý theo tầng: mỗi tầng của BFS là một phút. Đếm số cam tươi để biết khi nào dừng.",
        "Hết BFS mà còn cam tươi thì trả `-1`; không có cam tươi từ đầu thì trả `0`.",
      ],
      en: [
        "All initially rotten oranges spread at the same time: put **all** of them in the queue before the BFS (multi-source BFS).",
        "Process level by level: one BFS level is one minute. Count fresh oranges to know when to stop.",
        "If fresh oranges remain after the BFS, return `-1`; if there were none to begin with, return `0`.",
      ],
    },
  },
  {
    id: "shortest-path-binary-matrix",
    title: { vi: "Đường ngắn nhất trong ma trận nhị phân", en: "Shortest path in a binary matrix" },
    statement: {
      vi: "Lưới `n x n`, 0 là ô đi được, 1 là ô chặn. Mỗi bước đi sang một trong 8 ô xung quanh. Trả về số ô trên đường ngắn nhất từ góc trên trái tới góc dưới phải, hoặc `-1` nếu không có đường. Ví dụ: `[[0,0,0],[1,1,0],[1,1,0]]` → `4`.",
      en: "An `n x n` grid, 0 = open, 1 = blocked. Each move goes to one of the 8 neighbouring cells. Return the number of cells on the shortest path from top-left to bottom-right, or `-1` if there is none. Example: `[[0,0,0],[1,1,0],[1,1,0]]` → `4`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 1091,
    starter: String.raw`import java.util.*;

public class Main {
    // n x n grid, 0 = open, 1 = blocked. Moves go to any of the 8 neighbours.
    // Return the number of cells on the shortest path from top-left to bottom-right, or -1.
    static int shortestPath(int[][] grid) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(2, () -> shortestPath(new int[][]{{0, 1}, {1, 0}}));
        check(4, () -> shortestPath(new int[][]{{0, 0, 0}, {1, 1, 0}, {1, 1, 0}}));
        check(-1, () -> shortestPath(new int[][]{{1, 0, 0}, {1, 1, 0}, {1, 1, 0}}));
        check(1, () -> shortestPath(new int[][]{{0}}));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // n x n grid, 0 = open, 1 = blocked. Moves go to any of the 8 neighbours.
    // Return the number of cells on the shortest path from top-left to bottom-right, or -1.
    static int shortestPath(int[][] grid) {
        int n = grid.length;
        if (grid[0][0] == 1 || grid[n - 1][n - 1] == 1) return -1;
        Deque<int[]> queue = new ArrayDeque<>();
        queue.offer(new int[]{0, 0});
        grid[0][0] = 1;                                     // visited
        for (int dist = 1; !queue.isEmpty(); dist++) {
            for (int size = queue.size(); size > 0; size--) {
                int[] cell = queue.poll();
                if (cell[0] == n - 1 && cell[1] == n - 1) return dist;
                for (int dr = -1; dr <= 1; dr++) {
                    for (int dc = -1; dc <= 1; dc++) {
                        int r = cell[0] + dr, c = cell[1] + dc;
                        if (r >= 0 && r < n && c >= 0 && c < n && grid[r][c] == 0) {
                            grid[r][c] = 1;
                            queue.offer(new int[]{r, c});
                        }
                    }
                }
            }
        }
        return -1;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(2, () -> shortestPath(new int[][]{{0, 1}, {1, 0}}));
        check(4, () -> shortestPath(new int[][]{{0, 0, 0}, {1, 1, 0}, {1, 1, 0}}));
        check(-1, () -> shortestPath(new int[][]{{1, 0, 0}, {1, 1, 0}, {1, 1, 0}}));
        check(1, () -> shortestPath(new int[][]{{0}}));
        done();
    }
}
`,
    hints: {
      vi: [
        "Mọi bước có cùng chi phí, nên BFS tìm được đường ngắn nhất (không cần Dijkstra).",
        "Kiểm tra trước: ô đầu hoặc ô cuối bị chặn thì trả `-1` ngay.",
        "Đếm khoảng cách theo tầng BFS, bắt đầu từ 1 vì tính cả ô xuất phát.",
      ],
      en: [
        "Every move costs the same, so BFS finds the shortest path (no Dijkstra needed).",
        "Check first: if the start or end cell is blocked, return `-1` straight away.",
        "Count distance by BFS levels, starting at 1 because the start cell counts.",
      ],
    },
  },
  {
    id: "course-schedule-order",
    title: { vi: "Thứ tự học các môn", en: "Course schedule order" },
    statement: {
      vi: "Có `numCourses` môn, mỗi cặp `{course, mustTakeFirst}` nghĩa là phải học `mustTakeFirst` trước. Trả về một thứ tự học được hết các môn, hoặc mảng rỗng nếu không thể (có vòng phụ thuộc). Khi nhiều môn cùng sẵn sàng, học môn có số nhỏ hơn trước. Ví dụ: 4 môn, `[[1,0],[2,0],[3,1],[3,2]]` → `[0, 1, 2, 3]`.",
      en: "There are `numCourses` courses; each pair `{course, mustTakeFirst}` means `mustTakeFirst` comes first. Return an order that covers every course, or an empty array if that is impossible (a dependency cycle). When several courses are ready, take the smallest number first. Example: 4 courses, `[[1,0],[2,0],[3,1],[3,2]]` → `[0, 1, 2, 3]`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 210,
    starter: String.raw`import java.util.*;

public class Main {
    // prerequisites[i] = {course, mustTakeFirst}. Return one valid order to take all courses,
    // or an empty array if it is impossible. When several courses are ready, take the smallest-numbered first.
    static int[] findOrder(int numCourses, int[][] prerequisites) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[0, 1, 2, 3]", () -> Arrays.toString(findOrder(4, new int[][]{{1, 0}, {2, 0}, {3, 1}, {3, 2}})));
        check("[]", () -> Arrays.toString(findOrder(2, new int[][]{{1, 0}, {0, 1}})));   // cycle
        check("[]", () -> Arrays.toString(findOrder(1, new int[][]{{0, 0}})));           // self-dependency
        check("[0, 2, 1]", () -> Arrays.toString(findOrder(3, new int[][]{{1, 2}})));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // prerequisites[i] = {course, mustTakeFirst}. Return one valid order to take all courses,
    // or an empty array if it is impossible. When several courses are ready, take the smallest-numbered first.
    static int[] findOrder(int numCourses, int[][] prerequisites) {
        List<List<Integer>> next = new ArrayList<>();
        for (int i = 0; i < numCourses; i++) next.add(new ArrayList<>());
        int[] indegree = new int[numCourses];
        for (int[] p : prerequisites) {
            next.get(p[1]).add(p[0]);
            indegree[p[0]]++;
        }
        PriorityQueue<Integer> ready = new PriorityQueue<>();   // smallest ready course first
        for (int i = 0; i < numCourses; i++) if (indegree[i] == 0) ready.offer(i);
        int[] order = new int[numCourses];
        int taken = 0;
        while (!ready.isEmpty()) {
            int course = ready.poll();
            order[taken++] = course;
            for (int after : next.get(course)) {
                if (--indegree[after] == 0) ready.offer(after);
            }
        }
        return taken == numCourses ? order : new int[0];   // fewer => there is a cycle
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[0, 1, 2, 3]", () -> Arrays.toString(findOrder(4, new int[][]{{1, 0}, {2, 0}, {3, 1}, {3, 2}})));
        check("[]", () -> Arrays.toString(findOrder(2, new int[][]{{1, 0}, {0, 1}})));   // cycle
        check("[]", () -> Arrays.toString(findOrder(1, new int[][]{{0, 0}})));           // self-dependency
        check("[0, 2, 1]", () -> Arrays.toString(findOrder(3, new int[][]{{1, 2}})));
        done();
    }
}
`,
    hints: {
      vi: [
        "Đây là topological sort. Đếm in-degree (số môn tiên quyết còn thiếu) của từng môn.",
        "Thuật toán Kahn: đưa các môn có in-degree 0 vào hàng chờ; lấy ra một môn thì giảm in-degree của các môn phụ thuộc nó.",
        "Muốn \"số nhỏ trước\" thì dùng `PriorityQueue` làm hàng chờ. Xếp được ít hơn `numCourses` môn nghĩa là có vòng.",
      ],
      en: [
        "This is a topological sort. Count each course's in-degree (missing prerequisites).",
        "Kahn's algorithm: queue every course with in-degree 0; when you take one, decrement the in-degree of the courses that depend on it.",
        "For \"smallest first\", use a `PriorityQueue` as the ready queue. Ordering fewer than `numCourses` courses means there is a cycle.",
      ],
    },
  },
  {
    id: "redundant-connection",
    title: { vi: "Cạnh thừa tạo vòng", en: "Redundant connection" },
    statement: {
      vi: "Một cây trên các node `1..n` được thêm đúng một cạnh nữa, nên giờ có một vòng. Trả về cạnh làm đóng vòng; nếu có nhiều đáp án, trả về cạnh xuất hiện sau cùng trong input. Bạn cũng tự viết `find` và `union` của Union-Find. Ví dụ: `[[1,2],[1,3],[2,3]]` → `[2, 3]`.",
      en: "A tree on nodes `1..n` got exactly one extra edge, so it now contains a cycle. Return the edge that closes the cycle; if several qualify, return the one that appears last in the input. You also implement `find` and `union` of a Union-Find. Example: `[[1,2],[1,3],[2,3]]` → `[2, 3]`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 684,
    starter: String.raw`import java.util.*;

public class Main {
    static class UnionFind {
        private final int[] parent, rank;
        UnionFind(int n) {
            parent = new int[n];
            rank = new int[n];
            for (int i = 0; i < n; i++) parent[i] = i;
        }
        // Root of x's set.
        int find(int x) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
        // Merge the sets of a and b. Return false if they were already in the same set.
        boolean union(int a, int b) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    // A tree on nodes 1..n plus one extra edge. Return the edge that closes a cycle
    // (if several do, the one that appears last in the input).
    static int[] findRedundantConnection(int[][] edges) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[2, 3]", () -> Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {1, 3}, {2, 3}})));
        check("[1, 4]", () -> Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {2, 3}, {3, 4}, {1, 4}, {1, 5}})));
        check("[3, 1]", () -> Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {2, 3}, {3, 1}})));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    static class UnionFind {
        private final int[] parent, rank;
        UnionFind(int n) {
            parent = new int[n];
            rank = new int[n];
            for (int i = 0; i < n; i++) parent[i] = i;
        }
        // Root of x's set.
        int find(int x) {
            while (parent[x] != x) {
                parent[x] = parent[parent[x]];          // path halving
                x = parent[x];
            }
            return x;
        }
        // Merge the sets of a and b. Return false if they were already in the same set.
        boolean union(int a, int b) {
            int ra = find(a), rb = find(b);
            if (ra == rb) return false;
            if (rank[ra] < rank[rb]) { int t = ra; ra = rb; rb = t; }
            parent[rb] = ra;                            // attach the shorter tree under the taller
            if (rank[ra] == rank[rb]) rank[ra]++;
            return true;
        }
    }

    // A tree on nodes 1..n plus one extra edge. Return the edge that closes a cycle
    // (if several do, the one that appears last in the input).
    static int[] findRedundantConnection(int[][] edges) {
        UnionFind uf = new UnionFind(edges.length + 1);
        for (int[] e : edges) if (!uf.union(e[0], e[1])) return e;
        return new int[0];
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[2, 3]", () -> Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {1, 3}, {2, 3}})));
        check("[1, 4]", () -> Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {2, 3}, {3, 4}, {1, 4}, {1, 5}})));
        check("[3, 1]", () -> Arrays.toString(findRedundantConnection(new int[][]{{1, 2}, {2, 3}, {3, 1}})));
        done();
    }
}
`,
    hints: {
      vi: [
        "Thêm từng cạnh vào Union-Find. Cạnh nối hai node **đã** cùng một tập là cạnh tạo vòng.",
        "`find` đi theo `parent` tới gốc; nén đường đi (`parent[x] = parent[parent[x]]`) cho gần O(1).",
        "`union` gắn cây thấp hơn vào cây cao hơn (theo `rank`) và trả `false` nếu hai gốc trùng nhau.",
      ],
      en: [
        "Add the edges to a Union-Find one by one. An edge whose two ends are **already** in the same set closes the cycle.",
        "`find` follows `parent` up to the root; path compression (`parent[x] = parent[parent[x]]`) makes it nearly O(1).",
        "`union` attaches the shorter tree under the taller one (by `rank`) and returns `false` when both roots are the same.",
      ],
    },
  },
  {
    id: "network-delay-time",
    title: { vi: "Thời gian lan tín hiệu trong mạng", en: "Network delay time" },
    statement: {
      vi: "Có `n` node, mỗi cạnh có hướng `{from, to, ms}`. Một tín hiệu xuất phát từ node `k`. Trả về thời gian để mọi node nhận được tín hiệu, hoặc `-1` nếu có node không bao giờ nhận được. Ví dụ: cạnh `[[2,1,1],[2,3,1],[3,4,1]]`, n = 4, k = 2 → `2`.",
      en: "There are `n` nodes and directed edges `{from, to, ms}`. A signal starts at node `k`. Return how long it takes for every node to receive it, or `-1` if some node never does. Example: edges `[[2,1,1],[2,3,1],[3,4,1]]`, n = 4, k = 2 → `2`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 743,
    starter: String.raw`import java.util.*;

public class Main {
    // times[i] = {from, to, ms} directed edges on nodes 1..n. A signal starts at k.
    // Return how long until every node has received it, or -1 if some node never does.
    static int networkDelayTime(int[][] times, int n, int k) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(2, () -> networkDelayTime(new int[][]{{2, 1, 1}, {2, 3, 1}, {3, 4, 1}}, 4, 2));
        check(-1, () -> networkDelayTime(new int[][]{{1, 2, 1}}, 2, 2));
        // the detour 1->3->4->2 (cost 3) beats the direct edge 1->2 (cost 10)
        check(3, () -> networkDelayTime(new int[][]{{1, 2, 10}, {1, 3, 1}, {3, 4, 1}, {4, 2, 1}}, 4, 1));
        check(0, () -> networkDelayTime(new int[][]{}, 1, 1));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // times[i] = {from, to, ms} directed edges on nodes 1..n. A signal starts at k.
    // Return how long until every node has received it, or -1 if some node never does.
    static int networkDelayTime(int[][] times, int n, int k) {
        List<List<int[]>> adj = new ArrayList<>();
        for (int i = 0; i <= n; i++) adj.add(new ArrayList<>());
        for (int[] t : times) adj.get(t[0]).add(new int[]{t[1], t[2]});
        int[] dist = new int[n + 1];
        Arrays.fill(dist, Integer.MAX_VALUE);
        dist[k] = 0;
        PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1])); // (node, dist)
        pq.offer(new int[]{k, 0});
        while (!pq.isEmpty()) {
            int[] top = pq.poll();
            int u = top[0], d = top[1];
            if (d > dist[u]) continue;                    // stale entry
            for (int[] edge : adj.get(u)) {
                int v = edge[0], nd = d + edge[1];
                if (nd < dist[v]) {
                    dist[v] = nd;
                    pq.offer(new int[]{v, nd});
                }
            }
        }
        int worst = 0;
        for (int i = 1; i <= n; i++) {
            if (dist[i] == Integer.MAX_VALUE) return -1;
            worst = Math.max(worst, dist[i]);
        }
        return worst;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(2, () -> networkDelayTime(new int[][]{{2, 1, 1}, {2, 3, 1}, {3, 4, 1}}, 4, 2));
        check(-1, () -> networkDelayTime(new int[][]{{1, 2, 1}}, 2, 2));
        // the detour 1->3->4->2 (cost 3) beats the direct edge 1->2 (cost 10)
        check(3, () -> networkDelayTime(new int[][]{{1, 2, 10}, {1, 3, 1}, {3, 4, 1}, {4, 2, 1}}, 4, 1));
        check(0, () -> networkDelayTime(new int[][]{}, 1, 1));
        done();
    }
}
`,
    hints: {
      vi: [
        "Trọng số không âm và khác nhau: dùng Dijkstra, không dùng BFS thường.",
        "`PriorityQueue<int[]>` chứa cặp (node, khoảng cách), lấy cặp có khoảng cách nhỏ nhất. Bỏ qua cặp đã cũ (`d > dist[u]`).",
        "Đáp án là khoảng cách lớn nhất trong `dist`; còn node nào vẫn là vô cực thì trả `-1`.",
      ],
      en: [
        "Weights are non-negative and differ: use Dijkstra, not plain BFS.",
        "A `PriorityQueue<int[]>` of (node, distance) pairs, smallest distance first. Skip stale pairs (`d > dist[u]`).",
        "The answer is the largest value in `dist`; if any node is still at infinity, return `-1`.",
      ],
    },
  },
  {
    id: "coin-change",
    title: { vi: "Đổi tiền ít đồng xu nhất", en: "Coin change" },
    statement: {
      vi: "Có các mệnh giá xu (mỗi loại dùng không giới hạn). Trả về số đồng ít nhất để có đúng `amount`, hoặc `-1` nếu không thể. Thuật toán tham lam (lấy xu lớn nhất trước) có thể sai. Ví dụ: xu `[1, 3, 4]`, amount `6` → `2` (3 + 3).",
      en: "You have coin values, each with unlimited supply. Return the fewest coins that make exactly `amount`, or `-1` if impossible. Greedy (largest coin first) can be wrong. Example: coins `[1, 3, 4]`, amount `6` → `2` (3 + 3).",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 322,
    starter: String.raw`import java.util.*;

public class Main {
    // Fewest coins (unlimited supply of each value) that add up to amount, or -1 if impossible.
    static int coinChange(int[] coins, int amount) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> coinChange(new int[]{1, 2, 5}, 11));
        check(-1, () -> coinChange(new int[]{2}, 3));
        check(0, () -> coinChange(new int[]{1}, 0));
        check(2, () -> coinChange(new int[]{1, 3, 4}, 6));   // greedy would give 3
        check(20, () -> coinChange(new int[]{186, 419, 83, 408}, 6249));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Fewest coins (unlimited supply of each value) that add up to amount, or -1 if impossible.
    static int coinChange(int[] coins, int amount) {
        int[] dp = new int[amount + 1];                // dp[a] = fewest coins for amount a
        Arrays.fill(dp, amount + 1);                   // "infinity" that cannot overflow
        dp[0] = 0;
        for (int a = 1; a <= amount; a++) {
            for (int c : coins) {
                if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
            }
        }
        return dp[amount] > amount ? -1 : dp[amount];
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> coinChange(new int[]{1, 2, 5}, 11));
        check(-1, () -> coinChange(new int[]{2}, 3));
        check(0, () -> coinChange(new int[]{1}, 0));
        check(2, () -> coinChange(new int[]{1, 3, 4}, 6));   // greedy would give 3
        check(20, () -> coinChange(new int[]{186, 419, 83, 408}, 6249));
        done();
    }
}
`,
    hints: {
      vi: [
        "Gọi `dp[a]` là số xu ít nhất cho số tiền `a`; `dp[0] = 0`.",
        "`dp[a] = min(dp[a - c] + 1)` với mọi xu `c <= a`. Điền từ nhỏ đến lớn.",
        "Khởi tạo bằng `amount + 1` thay vì `Integer.MAX_VALUE` để `+ 1` không bị tràn; cuối cùng vẫn lớn hơn `amount` nghĩa là không có cách.",
      ],
      en: [
        "Let `dp[a]` be the fewest coins for amount `a`; `dp[0] = 0`.",
        "`dp[a] = min(dp[a - c] + 1)` over every coin `c <= a`. Fill from small to large.",
        "Initialise with `amount + 1` instead of `Integer.MAX_VALUE` so `+ 1` cannot overflow; a final value above `amount` means impossible.",
      ],
    },
  },
  {
    id: "longest-increasing-subsequence",
    title: { vi: "Dãy con tăng dài nhất", en: "Longest increasing subsequence" },
    statement: {
      vi: "Trả về độ dài của dãy con tăng hẳn dài nhất (các phần tử không cần đứng liền nhau). Bản O(n²) đã đủ qua test; thử thêm bản O(n log n). Ví dụ: `[10, 9, 2, 5, 3, 7, 101, 18]` → `4` (ví dụ `2, 3, 7, 18`).",
      en: "Return the length of the longest strictly increasing subsequence (elements need not be adjacent). An O(n²) solution passes the tests; then try O(n log n). Example: `[10, 9, 2, 5, 3, 7, 101, 18]` → `4` (for instance `2, 3, 7, 18`).",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 300,
    starter: String.raw`import java.util.*;

public class Main {
    // Length of the longest strictly increasing subsequence (elements need not be adjacent).
    static int lengthOfLIS(int[] nums) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> lengthOfLIS(new int[]{10, 9, 2, 5, 3, 7, 101, 18}));
        check(4, () -> lengthOfLIS(new int[]{0, 1, 0, 3, 2, 3}));
        check(1, () -> lengthOfLIS(new int[]{7, 7, 7, 7}));
        check(0, () -> lengthOfLIS(new int[]{}));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Length of the longest strictly increasing subsequence (elements need not be adjacent).
    static int lengthOfLIS(int[] nums) {
        int[] tails = new int[nums.length];            // tails[len-1] = smallest tail of an increasing run of length len
        int size = 0;
        for (int x : nums) {
            int lo = 0, hi = size;
            while (lo < hi) {                          // first tail >= x
                int mid = (lo + hi) >>> 1;
                if (tails[mid] < x) lo = mid + 1; else hi = mid;
            }
            tails[lo] = x;
            if (lo == size) size++;
        }
        return size;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(4, () -> lengthOfLIS(new int[]{10, 9, 2, 5, 3, 7, 101, 18}));
        check(4, () -> lengthOfLIS(new int[]{0, 1, 0, 3, 2, 3}));
        check(1, () -> lengthOfLIS(new int[]{7, 7, 7, 7}));
        check(0, () -> lengthOfLIS(new int[]{}));
        done();
    }
}
`,
    hints: {
      vi: [
        "O(n²): `dp[i]` = độ dài dãy tăng dài nhất **kết thúc tại** `i`, xét mọi `j < i` có `nums[j] < nums[i]`.",
        "O(n log n): giữ mảng `tails`, với `tails[len - 1]` là phần tử cuối nhỏ nhất của một dãy tăng dài `len`.",
        "Với mỗi `x`, tìm nhị phân vị trí đầu tiên có `tails[pos] >= x` rồi ghi đè; nếu `pos` ở cuối thì dãy dài thêm 1.",
      ],
      en: [
        "O(n²): `dp[i]` = length of the longest increasing run **ending at** `i`, checking every `j < i` with `nums[j] < nums[i]`.",
        "O(n log n): keep an array `tails`, where `tails[len - 1]` is the smallest possible last element of an increasing run of length `len`.",
        "For each `x`, binary-search the first `tails[pos] >= x` and overwrite it; if `pos` is the end, the length grows by 1.",
      ],
    },
  },
  {
    id: "longest-common-subsequence",
    title: { vi: "Dãy con chung dài nhất", en: "Longest common subsequence" },
    statement: {
      vi: "Trả về độ dài của dãy ký tự dài nhất xuất hiện theo đúng thứ tự trong cả hai chuỗi (không cần liền nhau). Ví dụ: `\"abcde\"` và `\"ace\"` → `3`.",
      en: "Return the length of the longest sequence of characters that appears, in order, in both strings (not necessarily contiguous). Example: `\"abcde\"` and `\"ace\"` → `3`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 1143,
    starter: String.raw`import java.util.*;

public class Main {
    // Length of the longest sequence of characters that appears, in order, in both strings.
    static int lcs(String a, String b) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> lcs("abcde", "ace"));
        check(0, () -> lcs("abc", "def"));
        check(0, () -> lcs("", "abc"));
        check(4, () -> lcs("AGGTAB", "GXTXAYB"));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Length of the longest sequence of characters that appears, in order, in both strings.
    static int lcs(String a, String b) {
        int m = a.length(), n = b.length();
        int[][] dp = new int[m + 1][n + 1];            // dp[i][j] = LCS of a[0..i) and b[0..j)
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
                        ? dp[i - 1][j - 1] + 1
                        : Math.max(dp[i - 1][j], dp[i][j - 1]);
            }
        }
        return dp[m][n];
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> lcs("abcde", "ace"));
        check(0, () -> lcs("abc", "def"));
        check(0, () -> lcs("", "abc"));
        check(4, () -> lcs("AGGTAB", "GXTXAYB"));
        done();
    }
}
`,
    hints: {
      vi: [
        "`dp[i][j]` = LCS của `a[0..i)` và `b[0..j)`; hàng và cột 0 đều bằng 0.",
        "Hai ký tự cuối bằng nhau thì `dp[i-1][j-1] + 1`; khác nhau thì lấy `max(dp[i-1][j], dp[i][j-1])`.",
      ],
      en: [
        "`dp[i][j]` = LCS of `a[0..i)` and `b[0..j)`; row 0 and column 0 are all 0.",
        "If the last characters match, `dp[i-1][j-1] + 1`; otherwise `max(dp[i-1][j], dp[i][j-1])`.",
      ],
    },
  },
  {
    id: "partition-equal-subset",
    title: { vi: "Chia mảng thành hai phần tổng bằng nhau", en: "Partition equal subset sum" },
    statement: {
      vi: "Cho mảng số nguyên dương, có chia được thành hai nhóm có tổng bằng nhau không? Ví dụ: `[1, 5, 11, 5]` → `true` (`[1, 5, 5]` và `[11]`), `[1, 2, 3, 5]` → `false`.",
      en: "Given an array of positive integers, can it be split into two groups with equal sums? Example: `[1, 5, 11, 5]` → `true` (`[1, 5, 5]` and `[11]`), `[1, 2, 3, 5]` → `false`.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 416,
    starter: String.raw`import java.util.*;

public class Main {
    // Can the array (positive ints) be split into two groups with equal sums?
    static boolean canPartition(int[] nums) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(true, () -> canPartition(new int[]{1, 5, 11, 5}));
        check(false, () -> canPartition(new int[]{1, 2, 3, 5}));
        check(false, () -> canPartition(new int[]{2, 2, 3}));      // odd total
        check(true, () -> canPartition(new int[]{3, 3, 3, 4, 5}));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Can the array (positive ints) be split into two groups with equal sums?
    static boolean canPartition(int[] nums) {
        int sum = Arrays.stream(nums).sum();
        if (sum % 2 == 1) return false;
        int target = sum / 2;
        boolean[] reach = new boolean[target + 1];     // reach[s] = some subset sums to s
        reach[0] = true;
        for (int x : nums) {
            for (int s = target; s >= x; s--) reach[s] |= reach[s - x];   // backwards: use x once
        }
        return reach[target];
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(true, () -> canPartition(new int[]{1, 5, 11, 5}));
        check(false, () -> canPartition(new int[]{1, 2, 3, 5}));
        check(false, () -> canPartition(new int[]{2, 2, 3}));      // odd total
        check(true, () -> canPartition(new int[]{3, 3, 3, 4, 5}));
        done();
    }
}
`,
    hints: {
      vi: [
        "Tổng lẻ thì chắc chắn không được. Tổng chẵn thì câu hỏi thành: có tập con nào tổng bằng `sum / 2` không?",
        "`reach[s]` = có tập con tổng bằng `s`. Bắt đầu với `reach[0] = true`.",
        "Với mỗi số `x`, duyệt `s` **từ lớn xuống nhỏ** để mỗi số chỉ được dùng một lần (giống knapsack 0/1).",
      ],
      en: [
        "An odd total is always impossible. With an even total the question becomes: is there a subset summing to `sum / 2`?",
        "`reach[s]` = some subset sums to `s`. Start with `reach[0] = true`.",
        "For each number `x`, loop `s` **from high to low** so each number is used at most once (like 0/1 knapsack).",
      ],
    },
  },
  {
    id: "knapsack-01",
    title: { vi: "Bài toán cái túi 0/1", en: "0/1 knapsack" },
    statement: {
      vi: "Mỗi món đồ có `weight[i]` và `value[i]`, mỗi món lấy tối đa một lần. Trả về tổng giá trị lớn nhất mà tổng trọng lượng không vượt `capacity`. Ví dụ: weight `[1, 3, 4, 5]`, value `[1, 4, 5, 7]`, capacity `7` → `9` (món nặng 3 và 4).",
      en: "Each item has `weight[i]` and `value[i]` and can be taken at most once. Return the best total value whose total weight fits in `capacity`. Example: weights `[1, 3, 4, 5]`, values `[1, 4, 5, 7]`, capacity `7` → `9` (the items of weight 3 and 4).",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    starter: String.raw`import java.util.*;

public class Main {
    // Each item i has weight[i] and value[i] and can be taken at most once.
    // Return the best total value that fits in capacity.
    static int knapsack(int[] weight, int[] value, int capacity) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(9, () -> knapsack(new int[]{1, 3, 4, 5}, new int[]{1, 4, 5, 7}, 7));
        check(0, () -> knapsack(new int[]{5}, new int[]{10}, 4));
        check(10, () -> knapsack(new int[]{2}, new int[]{10}, 4));   // the item is taken once, not twice
        check(220, () -> knapsack(new int[]{10, 20, 30}, new int[]{60, 100, 120}, 50));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Each item i has weight[i] and value[i] and can be taken at most once.
    // Return the best total value that fits in capacity.
    static int knapsack(int[] weight, int[] value, int capacity) {
        int[] dp = new int[capacity + 1];              // dp[c] = best value with capacity c
        for (int i = 0; i < weight.length; i++) {
            for (int c = capacity; c >= weight[i]; c--) {   // backwards: each item used at most once
                dp[c] = Math.max(dp[c], dp[c - weight[i]] + value[i]);
            }
        }
        return dp[capacity];
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(9, () -> knapsack(new int[]{1, 3, 4, 5}, new int[]{1, 4, 5, 7}, 7));
        check(0, () -> knapsack(new int[]{5}, new int[]{10}, 4));
        check(10, () -> knapsack(new int[]{2}, new int[]{10}, 4));   // the item is taken once, not twice
        check(220, () -> knapsack(new int[]{10, 20, 30}, new int[]{60, 100, 120}, 50));
        done();
    }
}
`,
    hints: {
      vi: [
        "`dp[c]` = giá trị tốt nhất với sức chứa `c`, xét dần từng món.",
        "Với món `i`: `dp[c] = max(dp[c], dp[c - weight[i]] + value[i])`.",
        "Duyệt `c` từ `capacity` xuống `weight[i]`; duyệt tăng dần sẽ cho phép lấy một món nhiều lần (đó là knapsack không giới hạn).",
      ],
      en: [
        "`dp[c]` = best value with capacity `c`, considering items one at a time.",
        "For item `i`: `dp[c] = max(dp[c], dp[c - weight[i]] + value[i])`.",
        "Loop `c` from `capacity` down to `weight[i]`; looping upwards would let an item be taken many times (that is the unbounded knapsack).",
      ],
    },
  },
  {
    id: "edit-distance",
    title: { vi: "Khoảng cách chỉnh sửa", en: "Edit distance" },
    statement: {
      vi: "Trả về số thao tác ít nhất để biến chuỗi `a` thành chuỗi `b`, với ba thao tác trên một ký tự: chèn, xoá, thay. Ví dụ: `\"horse\"` → `\"ros\"` cần `3` thao tác.",
      en: "Return the minimum number of operations that turn string `a` into string `b`, using three single-character operations: insert, delete, replace. Example: `\"horse\"` → `\"ros\"` takes `3` operations.",
    },
    level: "medium",
    topic: "graphs-dp",
    post: "do-thi-va-quy-hoach-dong",
    leetcode: 72,
    starter: String.raw`import java.util.*;

public class Main {
    // Minimum number of single-character inserts, deletes or replacements that turn a into b.
    static int minDistance(String a, String b) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> minDistance("horse", "ros"));
        check(5, () -> minDistance("intention", "execution"));
        check(3, () -> minDistance("", "abc"));
        check(0, () -> minDistance("abc", "abc"));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Minimum number of single-character inserts, deletes or replacements that turn a into b.
    static int minDistance(String a, String b) {
        int m = a.length(), n = b.length();
        int[][] dp = new int[m + 1][n + 1];            // dp[i][j] = edits to turn a[0..i) into b[0..j)
        for (int i = 0; i <= m; i++) dp[i][0] = i;
        for (int j = 0; j <= n; j++) dp[0][j] = j;
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                if (a.charAt(i - 1) == b.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1];
                else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1],              // replace
                                    Math.min(dp[i - 1][j], dp[i][j - 1])); // delete, insert
            }
        }
        return dp[m][n];
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(3, () -> minDistance("horse", "ros"));
        check(5, () -> minDistance("intention", "execution"));
        check(3, () -> minDistance("", "abc"));
        check(0, () -> minDistance("abc", "abc"));
        done();
    }
}
`,
    hints: {
      vi: [
        "`dp[i][j]` = số thao tác để biến `a[0..i)` thành `b[0..j)`. `dp[i][0] = i` (xoá hết), `dp[0][j] = j` (chèn hết).",
        "Hai ký tự cuối bằng nhau thì `dp[i][j] = dp[i-1][j-1]`.",
        "Khác nhau thì `1 + min` của ba ô: `dp[i-1][j-1]` (thay), `dp[i-1][j]` (xoá), `dp[i][j-1]` (chèn).",
      ],
      en: [
        "`dp[i][j]` = operations to turn `a[0..i)` into `b[0..j)`. `dp[i][0] = i` (delete all), `dp[0][j] = j` (insert all).",
        "If the last characters match, `dp[i][j] = dp[i-1][j-1]`.",
        "Otherwise `1 + min` of three cells: `dp[i-1][j-1]` (replace), `dp[i-1][j]` (delete), `dp[i][j-1]` (insert).",
      ],
    },
  },
  {
    id: "generic-max",
    title: { vi: "Hàm max generic", en: "A generic max method" },
    statement: {
      vi: "Viết method generic trả về phần tử lớn nhất của một list bất kỳ có thể so sánh được, hoặc `Optional.empty()` nếu list rỗng. Method phải nhận được cả kiểu kế thừa `compareTo` từ class cha (như `ReleaseVersion extends Version implements Comparable<Version>`). Bạn tự đổi chữ ký method cho đúng. Ví dụ: `[3, 9, 2]` → `Optional[9]`.",
      en: "Write a generic method that returns the largest element of any list of comparable things, or `Optional.empty()` for an empty list. It must also accept types that inherit `compareTo` from a parent (such as `ReleaseVersion extends Version implements Comparable<Version>`). You fix the method signature yourself. Example: `[3, 9, 2]` → `Optional[9]`.",
    },
    level: "medium",
    topic: "generics",
    post: "generics-wildcard-va-pecs",
    starter: String.raw`import java.util.*;

public class Main {
    // Return the largest element of any list whose elements can be compared, or Optional.empty()
    // for an empty list. Must also accept types that inherit compareTo from a parent class.
    static Object max(List<?> items) {   // TODO: turn this into a generic method with the right bound
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // Version extends a Comparable<Version> parent, like java.sql.Timestamp and java.util.Date.
    static class Version implements Comparable<Version> {
        final int major, minor;
        Version(int major, int minor) { this.major = major; this.minor = minor; }
        public int compareTo(Version o) { return major != o.major ? Integer.compare(major, o.major) : Integer.compare(minor, o.minor); }
        public String toString() { return major + "." + minor; }
    }
    static class ReleaseVersion extends Version {
        ReleaseVersion(int major, int minor) { super(major, minor); }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("Optional[9]", () -> max(List.of(3, 9, 2)));
        check("Optional[pear]", () -> max(List.of("apple", "pear", "fig")));
        check("Optional.empty", () -> max(List.<Integer>of()));
        check("Optional[2.1]", () -> max(List.of(new ReleaseVersion(1, 9), new ReleaseVersion(2, 1), new ReleaseVersion(2, 0))));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // Return the largest element of any list whose elements can be compared, or Optional.empty()
    // for an empty list. Must also accept types that inherit compareTo from a parent class.
    static <T extends Comparable<? super T>> Optional<T> max(List<? extends T> items) {
        T best = null;
        for (T x : items) if (best == null || x.compareTo(best) > 0) best = x;
        return Optional.ofNullable(best);
    }

    // Version extends a Comparable<Version> parent, like java.sql.Timestamp and java.util.Date.
    static class Version implements Comparable<Version> {
        final int major, minor;
        Version(int major, int minor) { this.major = major; this.minor = minor; }
        public int compareTo(Version o) { return major != o.major ? Integer.compare(major, o.major) : Integer.compare(minor, o.minor); }
        public String toString() { return major + "." + minor; }
    }
    static class ReleaseVersion extends Version {
        ReleaseVersion(int major, int minor) { super(major, minor); }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("Optional[9]", () -> max(List.of(3, 9, 2)));
        check("Optional[pear]", () -> max(List.of("apple", "pear", "fig")));
        check("Optional.empty", () -> max(List.<Integer>of()));
        check("Optional[2.1]", () -> max(List.of(new ReleaseVersion(1, 9), new ReleaseVersion(2, 1), new ReleaseVersion(2, 0))));
        done();
    }
}
`,
    hints: {
      vi: [
        "Bắt đầu với `<T extends Comparable<T>>` và xem vì sao `List<ReleaseVersion>` không compile.",
        "`ReleaseVersion` là `Comparable<Version>`, không phải `Comparable<ReleaseVersion>`. Bound đúng là `Comparable<? super T>`, giống chữ ký của `Collections.max`.",
        "Theo PECS, list chỉ được đọc (producer) nên tham số có thể là `List<? extends T>`.",
      ],
      en: [
        "Start with `<T extends Comparable<T>>` and see why `List<ReleaseVersion>` does not compile.",
        "`ReleaseVersion` is a `Comparable<Version>`, not a `Comparable<ReleaseVersion>`. The right bound is `Comparable<? super T>`, as in `Collections.max`.",
        "By PECS the list is only read (a producer), so the parameter can be `List<? extends T>`.",
      ],
    },
  },
  {
    id: "revenue-by-customer",
    title: { vi: "Viết lại vòng lặp bằng groupingBy", en: "Rewrite a loop with groupingBy" },
    statement: {
      vi: "Trong code có sẵn một vòng lặp cộng doanh thu các đơn `PAID` theo từng khách. Viết lại bằng một stream pipeline duy nhất, kết quả là map sắp theo tên khách. Ví dụ: bob 300 PAID, alice 100 PAID, alice 999 CANCELLED, alice 50 PAID → `{alice=150, bob=300}`.",
      en: "The code contains a loop that sums the revenue of `PAID` orders per customer. Rewrite it as a single stream pipeline that returns a map sorted by customer name. Example: bob 300 PAID, alice 100 PAID, alice 999 CANCELLED, alice 50 PAID → `{alice=150, bob=300}`.",
    },
    level: "easy",
    topic: "lambda-stream",
    post: "lambda-va-stream-api",
    starter: String.raw`import java.util.*;
import java.util.stream.*;

public class Main {
    record Order(String customer, String status, long amount) {}

    // The loop version to rewrite as a single stream pipeline:
    //   Map<String, Long> out = new TreeMap<>();
    //   for (Order o : orders)
    //       if (o.status().equals("PAID")) out.merge(o.customer(), o.amount(), Long::sum);
    // Return PAID revenue per customer, sorted by customer name.
    static Map<String, Long> revenueByCustomer(List<Order> orders) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static final List<Order> ORDERS = List.of(
            new Order("bob", "PAID", 300), new Order("alice", "PAID", 100),
            new Order("alice", "CANCELLED", 999), new Order("alice", "PAID", 50),
            new Order("carol", "PENDING", 70));

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("{alice=150, bob=300}", () -> revenueByCustomer(ORDERS));
        check("{}", () -> revenueByCustomer(List.of()));
        check("{}", () -> revenueByCustomer(List.of(new Order("dan", "REFUNDED", 5))));
        check("TreeMap", () -> revenueByCustomer(ORDERS).getClass().getSimpleName());   // sorted map, not HashMap
        done();
    }
}
`,
    solution: String.raw`import java.util.*;
import java.util.stream.*;

public class Main {
    record Order(String customer, String status, long amount) {}

    // The loop version to rewrite as a single stream pipeline:
    //   Map<String, Long> out = new TreeMap<>();
    //   for (Order o : orders)
    //       if (o.status().equals("PAID")) out.merge(o.customer(), o.amount(), Long::sum);
    // Return PAID revenue per customer, sorted by customer name.
    static Map<String, Long> revenueByCustomer(List<Order> orders) {
        return orders.stream()
                .filter(o -> o.status().equals("PAID"))
                .collect(Collectors.groupingBy(Order::customer, TreeMap::new,
                        Collectors.summingLong(Order::amount)));
    }

    static final List<Order> ORDERS = List.of(
            new Order("bob", "PAID", 300), new Order("alice", "PAID", 100),
            new Order("alice", "CANCELLED", 999), new Order("alice", "PAID", 50),
            new Order("carol", "PENDING", 70));

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("{alice=150, bob=300}", () -> revenueByCustomer(ORDERS));
        check("{}", () -> revenueByCustomer(List.of()));
        check("{}", () -> revenueByCustomer(List.of(new Order("dan", "REFUNDED", 5))));
        check("TreeMap", () -> revenueByCustomer(ORDERS).getClass().getSimpleName());   // sorted map, not HashMap
        done();
    }
}
`,
    hints: {
      vi: [
        "`filter` trước để chỉ còn đơn `PAID`.",
        "`Collectors.groupingBy` có bản ba tham số: hàm lấy key, factory của map (`TreeMap::new`), và downstream collector.",
        "Downstream để cộng là `Collectors.summingLong(Order::amount)`.",
      ],
      en: [
        "`filter` first so only `PAID` orders remain.",
        "`Collectors.groupingBy` has a three-argument form: the key function, a map factory (`TreeMap::new`) and a downstream collector.",
        "The summing downstream is `Collectors.summingLong(Order::amount)`.",
      ],
    },
  },
  {
    id: "money-record",
    title: { vi: "Record Money có kiểm tra dữ liệu", en: "A validated Money record" },
    statement: {
      vi: "Hoàn thiện record `Money(amount, currency)` bất biến. Compact constructor kiểm tra: không `null`, mã tiền là 3 chữ in hoa, số tiền không âm, và chuẩn hoá về 2 chữ số thập phân. `add` chỉ cộng được cùng loại tiền, khác loại thì ném `IllegalArgumentException`. Ví dụ: `new Money(new BigDecimal(\"10.5\"), \"USD\")` → `Money[amount=10.50, currency=USD]`.",
      en: "Finish the immutable record `Money(amount, currency)`. Its compact constructor checks: no `null`s, the currency is 3 upper-case letters, the amount is not negative, and the amount is normalised to 2 decimals. `add` only works for the same currency and throws `IllegalArgumentException` otherwise. Example: `new Money(new BigDecimal(\"10.5\"), \"USD\")` → `Money[amount=10.50, currency=USD]`.",
    },
    level: "easy",
    topic: "modern-java",
    post: "java-17-21-record-sealed-pattern-matching",
    starter: String.raw`import java.math.BigDecimal;
import java.util.*;

public class Main {
    // An immutable amount of money. Rules, checked once in the constructor:
    //  - currency is a 3-letter upper-case code ("VND", "USD"), amount is not null and not negative
    //  - amount is stored with 2 decimals: new Money(new BigDecimal("10.5"), "USD").amount() is 10.50
    // add() only works for the same currency, otherwise IllegalArgumentException.
    record Money(BigDecimal amount, String currency) {
        Money {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }

        Money add(Money other) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    static String attempt(Case c) {
        try { return String.valueOf(c.run()); } catch (Exception e) { return e.getClass().getSimpleName(); }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("Money[amount=10.50, currency=USD]", () -> new Money(new BigDecimal("10.5"), "USD"));
        check("Money[amount=3.75, currency=VND]",
                () -> new Money(new BigDecimal("1.25"), "VND").add(new Money(new BigDecimal("2.5"), "VND")));
        check(true, () -> new Money(new BigDecimal("1.0"), "USD").equals(new Money(new BigDecimal("1.00"), "USD")));
        check("IllegalArgumentException", () -> attempt(() -> new Money(new BigDecimal("-1"), "USD")));
        check("IllegalArgumentException", () -> attempt(() -> new Money(BigDecimal.ONE, "usd")));
        done();
    }
}
`,
    solution: String.raw`import java.math.BigDecimal;
import java.util.*;

public class Main {
    // An immutable amount of money. Rules, checked once in the constructor:
    //  - currency is a 3-letter upper-case code ("VND", "USD"), amount is not null and not negative
    //  - amount is stored with 2 decimals: new Money(new BigDecimal("10.5"), "USD").amount() is 10.50
    // add() only works for the same currency, otherwise IllegalArgumentException.
    record Money(BigDecimal amount, String currency) {
        Money {
            Objects.requireNonNull(amount, "amount");
            Objects.requireNonNull(currency, "currency");
            if (!currency.matches("[A-Z]{3}")) throw new IllegalArgumentException("bad currency: " + currency);
            if (amount.signum() < 0) throw new IllegalArgumentException("negative amount: " + amount);
            amount = amount.setScale(2, java.math.RoundingMode.HALF_UP);   // reassigning the parameter sets the field
        }

        Money add(Money other) {
            if (!currency.equals(other.currency)) throw new IllegalArgumentException("currency mismatch");
            return new Money(amount.add(other.amount), currency);
        }
    }

    static String attempt(Case c) {
        try { return String.valueOf(c.run()); } catch (Exception e) { return e.getClass().getSimpleName(); }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("Money[amount=10.50, currency=USD]", () -> new Money(new BigDecimal("10.5"), "USD"));
        check("Money[amount=3.75, currency=VND]",
                () -> new Money(new BigDecimal("1.25"), "VND").add(new Money(new BigDecimal("2.5"), "VND")));
        check(true, () -> new Money(new BigDecimal("1.0"), "USD").equals(new Money(new BigDecimal("1.00"), "USD")));
        check("IllegalArgumentException", () -> attempt(() -> new Money(new BigDecimal("-1"), "USD")));
        check("IllegalArgumentException", () -> attempt(() -> new Money(BigDecimal.ONE, "usd")));
        done();
    }
}
`,
    hints: {
      vi: [
        "Compact constructor `Money { ... }` chạy trước khi field được gán; gán lại tham số `amount = ...` là đổi giá trị sẽ lưu vào field.",
        "`amount.setScale(2, RoundingMode.HALF_UP)` chuẩn hoá scale. Nhờ vậy `1.0` và `1.00` thành hai record bằng nhau (vì `BigDecimal.equals` có so scale).",
        "Kiểm tra mã tiền bằng `currency.matches(\"[A-Z]{3}\")`.",
      ],
      en: [
        "The compact constructor `Money { ... }` runs before the fields are assigned; reassigning the parameter `amount = ...` changes what gets stored.",
        "`amount.setScale(2, RoundingMode.HALF_UP)` normalises the scale. That makes `1.0` and `1.00` equal records (since `BigDecimal.equals` compares scale).",
        "Validate the currency with `currency.matches(\"[A-Z]{3}\")`.",
      ],
    },
  },
  {
    id: "payment-result-switch",
    title: { vi: "Sealed interface và switch pattern", en: "Sealed types and pattern-matching switch" },
    statement: {
      vi: "Một thanh toán kết thúc ở đúng một trong ba dạng: `Approved`, `Declined`, `Pending`, khai báo bằng sealed interface và record. Viết `describe` trả về thông báo cho khách bằng một switch expression với record pattern, không dùng chuỗi `instanceof`. Ví dụ: `new Declined(\"timeout\", true)` → `\"Declined: timeout. Please try again\"`.",
      en: "A payment ends in exactly one of three shapes, `Approved`, `Declined` or `Pending`, declared as a sealed interface with records. Write `describe`, which returns the customer message using a switch expression with record patterns, not an `instanceof` chain. Example: `new Declined(\"timeout\", true)` → `\"Declined: timeout. Please try again\"`.",
    },
    level: "easy",
    topic: "modern-java",
    post: "java-17-21-record-sealed-pattern-matching",
    starter: String.raw`import java.util.*;

public class Main {
    // A payment ends in exactly one of three shapes. Because the interface is sealed,
    // a switch over it needs no default branch, and the compiler complains if you forget a case.
    sealed interface PaymentResult permits Approved, Declined, Pending {}
    record Approved(String txId, long amount) implements PaymentResult {}
    record Declined(String reason, boolean retryable) implements PaymentResult {}
    record Pending(int secondsUntilCheck) implements PaymentResult {}

    // Message for the customer:
    //   Approved             -> "Paid <amount> (tx <txId>)"
    //   Declined, retryable  -> "Declined: <reason>. Please try again"
    //   Declined, otherwise  -> "Declined: <reason>"
    //   Pending              -> "Processing, check again in <n>s"
    // Use a switch expression with record patterns, no instanceof chains.
    static String describe(PaymentResult r) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("Paid 250000 (tx T-1)", () -> describe(new Approved("T-1", 250_000)));
        check("Declined: insufficient funds", () -> describe(new Declined("insufficient funds", false)));
        check("Declined: timeout. Please try again", () -> describe(new Declined("timeout", true)));
        check("Processing, check again in 30s", () -> describe(new Pending(30)));
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // A payment ends in exactly one of three shapes. Because the interface is sealed,
    // a switch over it needs no default branch, and the compiler complains if you forget a case.
    sealed interface PaymentResult permits Approved, Declined, Pending {}
    record Approved(String txId, long amount) implements PaymentResult {}
    record Declined(String reason, boolean retryable) implements PaymentResult {}
    record Pending(int secondsUntilCheck) implements PaymentResult {}

    // Message for the customer:
    //   Approved             -> "Paid <amount> (tx <txId>)"
    //   Declined, retryable  -> "Declined: <reason>. Please try again"
    //   Declined, otherwise  -> "Declined: <reason>"
    //   Pending              -> "Processing, check again in <n>s"
    // Use a switch expression with record patterns, no instanceof chains.
    static String describe(PaymentResult r) {
        return switch (r) {
            case Approved(String txId, long amount) -> "Paid " + amount + " (tx " + txId + ")";
            case Declined(String reason, boolean retryable) when retryable -> "Declined: " + reason + ". Please try again";
            case Declined(String reason, boolean retryable) -> "Declined: " + reason;
            case Pending(int seconds) -> "Processing, check again in " + seconds + "s";
        };
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("Paid 250000 (tx T-1)", () -> describe(new Approved("T-1", 250_000)));
        check("Declined: insufficient funds", () -> describe(new Declined("insufficient funds", false)));
        check("Declined: timeout. Please try again", () -> describe(new Declined("timeout", true)));
        check("Processing, check again in 30s", () -> describe(new Pending(30)));
        done();
    }
}
`,
    hints: {
      vi: [
        "`case Approved(String txId, long amount) -> ...` vừa kiểm tra kiểu vừa tách field.",
        "Dùng guard `when retryable` để tách hai trường hợp của `Declined`; case có guard phải đứng trước case không guard.",
        "Vì interface là sealed, switch không cần `default`; thêm kiểu con mới mà quên case thì compiler báo lỗi.",
      ],
      en: [
        "`case Approved(String txId, long amount) -> ...` checks the type and unpacks the fields at once.",
        "Use the guard `when retryable` to split the two `Declined` cases; the guarded case must come before the unguarded one.",
        "Because the interface is sealed, the switch needs no `default`; add a new subtype and forget a case, and the compiler complains.",
      ],
    },
  },
  {
    id: "parallel-sum-executor",
    title: { vi: "Tính tổng song song với ExecutorService", en: "Parallel sum with an ExecutorService" },
    statement: {
      vi: "Chia mảng thành `parts` đoạn liên tiếp, mỗi đoạn tính tổng trong một task trên pool được truyền vào, rồi cộng các kết quả lại. Tổng có thể vượt `int`. Không được shutdown pool, vì pool là của người gọi. Ví dụ: `1..100`, 4 phần → `5050`.",
      en: "Split the array into `parts` contiguous chunks, sum each chunk in its own task on the given pool, then add the partial results. The total may exceed `int`. Do not shut the pool down; the caller owns it. Example: `1..100` in 4 parts → `5050`.",
    },
    level: "medium",
    topic: "threads",
    post: "executorservice-va-virtual-thread",
    starter: String.raw`import java.util.*;
import java.util.concurrent.*;

public class Main {
    // Sum nums by splitting it into parts contiguous chunks, summing each chunk as a separate task
    // on the given pool, then adding up the partial results. Use long: the total can exceed int.
    // Do not shut down the pool here, the caller owns it.
    static long parallelSum(int[] nums, int parts, ExecutorService pool) throws Exception {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static int[] range(int n) { int[] a = new int[n]; for (int i = 0; i < n; i++) a[i] = i + 1; return a; }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
            check(5050L, () -> parallelSum(range(100), 4, pool));
            check(500000500000L, () -> parallelSum(range(1_000_000), 8, pool));   // overflows int
            check(6L, () -> parallelSum(new int[]{1, 2, 3}, 10, pool));          // more parts than elements
            check(0L, () -> parallelSum(new int[]{}, 3, pool));
        }
        done();
    }
}
`,
    solution: String.raw`import java.util.*;
import java.util.concurrent.*;

public class Main {
    // Sum nums by splitting it into parts contiguous chunks, summing each chunk as a separate task
    // on the given pool, then adding up the partial results. Use long: the total can exceed int.
    // Do not shut down the pool here, the caller owns it.
    static long parallelSum(int[] nums, int parts, ExecutorService pool) throws Exception {
        int chunk = (nums.length + parts - 1) / parts;       // ceiling division
        List<Future<Long>> futures = new ArrayList<>();
        for (int from = 0; from < nums.length; from += chunk) {
            int lo = from, hi = Math.min(nums.length, from + chunk);
            futures.add(pool.submit(() -> {
                long s = 0;
                for (int i = lo; i < hi; i++) s += nums[i];
                return s;
            }));
        }
        long total = 0;
        for (Future<Long> f : futures) total += f.get();      // waits for each task in turn
        return total;
    }

    static int[] range(int n) { int[] a = new int[n]; for (int i = 0; i < n; i++) a[i] = i + 1; return a; }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
            check(5050L, () -> parallelSum(range(100), 4, pool));
            check(500000500000L, () -> parallelSum(range(1_000_000), 8, pool));   // overflows int
            check(6L, () -> parallelSum(new int[]{1, 2, 3}, 10, pool));          // more parts than elements
            check(0L, () -> parallelSum(new int[]{}, 3, pool));
        }
        done();
    }
}
`,
    hints: {
      vi: [
        "Kích thước mỗi đoạn là phép chia làm tròn lên: `(n + parts - 1) / parts`. Mảng rỗng hoặc `parts` lớn hơn `n` vẫn phải chạy đúng.",
        "`pool.submit(() -> {...})` với lambda trả về `long` cho ra `Future<Long>`. Biến dùng trong lambda phải effectively final, nên copy chỉ số ra biến cục bộ.",
        "Submit hết các task trước rồi mới `get()` từng cái; `get()` ngay sau mỗi lần submit sẽ chạy tuần tự.",
      ],
      en: [
        "The chunk size is a ceiling division: `(n + parts - 1) / parts`. An empty array, or more parts than elements, must still work.",
        "`pool.submit(() -> {...})` with a lambda returning `long` gives a `Future<Long>`. Variables captured by the lambda must be effectively final, so copy the indices into locals.",
        "Submit every task first, then call `get()` on each; calling `get()` right after each submit makes it sequential.",
      ],
    },
  },
  {
    id: "thread-safe-counter",
    title: { vi: "Bộ đếm an toàn luồng: synchronized và AtomicLong", en: "Thread-safe counter: synchronized vs AtomicLong" },
    statement: {
      vi: "`count++` không an toàn khi nhiều thread cùng gọi, vì đó là ba bước đọc, cộng, ghi. Viết hai bộ đếm đúng: `SyncCounter` dùng `synchronized` và `AtomicCounter` dùng class trong `java.util.concurrent.atomic`. Test cho 8 thread mỗi thread tăng 10.000 lần cùng lúc. Ví dụ: 8 × 10.000 lần `increment()` → `get()` = `80000`.",
      en: "`count++` is not safe when many threads call it, because it is three steps: read, add, write. Write two correct counters: `SyncCounter` with `synchronized` and `AtomicCounter` with a class from `java.util.concurrent.atomic`. The test starts 8 threads that each increment 10,000 times at the same moment. Example: 8 × 10,000 calls to `increment()` → `get()` = `80000`.",
    },
    level: "easy",
    topic: "jmm-locks",
    post: "race-condition-volatile-deadlock",
    starter: String.raw`import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;

public class Main {
    interface Counter { void increment(); long get(); }

    // The broken version: count++ is read-modify-write, so two threads can both read 5 and both write 6.
    static class UnsafeCounter implements Counter {
        private long count;
        public void increment() { count++; }
        public long get() { return count; }
    }

    // Fix 1: a lock around the read-modify-write.
    static class SyncCounter implements Counter {
        // TODO: fields
        public void increment() {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
        public long get() {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    // Fix 2: lock-free, using a compare-and-set based class from java.util.concurrent.atomic.
    static class AtomicCounter implements Counter {
        // TODO: fields
        public void increment() {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
        public long get() {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    // Start threads workers at the same moment; each increments perThread times.
    static long hammer(Counter c, int threads, int perThread) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            List<Future<?>> fs = new ArrayList<>();
            for (int t = 0; t < threads; t++) fs.add(pool.submit(() -> {
                start.await();
                for (int i = 0; i < perThread; i++) c.increment();
                return null;
            }));
            start.countDown();
            for (Future<?> f : fs) f.get(10, TimeUnit.SECONDS);   // rethrows a worker's exception
        }
        return c.get();
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(80000, () -> hammer(new SyncCounter(), 8, 10_000));
        check(80000, () -> hammer(new AtomicCounter(), 8, 10_000));
        check(1, () -> { Counter c = new AtomicCounter(); c.increment(); return c.get(); });
        check(0, () -> new SyncCounter().get());
        // Try it: hammer(new UnsafeCounter(), 8, 10_000) usually returns less than 80000.
        done();
    }
}
`,
    solution: String.raw`import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;

public class Main {
    interface Counter { void increment(); long get(); }

    // The broken version: count++ is read-modify-write, so two threads can both read 5 and both write 6.
    static class UnsafeCounter implements Counter {
        private long count;
        public void increment() { count++; }
        public long get() { return count; }
    }

    // Fix 1: a lock around the read-modify-write.
    static class SyncCounter implements Counter {
        private long count;
        public void increment() {
            synchronized (this) { count++; }
        }
        public long get() {
            synchronized (this) { return count; }   // the lock also guarantees we see the latest value
        }
    }

    // Fix 2: lock-free, using a compare-and-set based class from java.util.concurrent.atomic.
    static class AtomicCounter implements Counter {
        private final AtomicLong count = new AtomicLong();
        public void increment() {
            count.incrementAndGet();
        }
        public long get() {
            return count.get();
        }
    }

    // Start threads workers at the same moment; each increments perThread times.
    static long hammer(Counter c, int threads, int perThread) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            List<Future<?>> fs = new ArrayList<>();
            for (int t = 0; t < threads; t++) fs.add(pool.submit(() -> {
                start.await();
                for (int i = 0; i < perThread; i++) c.increment();
                return null;
            }));
            start.countDown();
            for (Future<?> f : fs) f.get(10, TimeUnit.SECONDS);   // rethrows a worker's exception
        }
        return c.get();
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check(80000, () -> hammer(new SyncCounter(), 8, 10_000));
        check(80000, () -> hammer(new AtomicCounter(), 8, 10_000));
        check(1, () -> { Counter c = new AtomicCounter(); c.increment(); return c.get(); });
        check(0, () -> new SyncCounter().get());
        // Try it: hammer(new UnsafeCounter(), 8, 10_000) usually returns less than 80000.
        done();
    }
}
`,
    hints: {
      vi: [
        "Với `synchronized`, cả `increment` và `get` đều phải lấy cùng một lock; thiếu ở `get` thì không chắc thấy giá trị mới nhất.",
        "`AtomicLong.incrementAndGet()` dùng compare-and-set, không cần lock.",
        "Khi tranh chấp rất cao, `LongAdder` còn nhanh hơn `AtomicLong`, đổi lại `sum()` không phải ảnh chụp tức thời.",
      ],
      en: [
        "With `synchronized`, both `increment` and `get` must take the same lock; skipping it in `get` means you may not see the latest value.",
        "`AtomicLong.incrementAndGet()` uses compare-and-set, no lock needed.",
        "Under very high contention `LongAdder` beats `AtomicLong`, at the cost of `sum()` not being an instant snapshot.",
      ],
    },
  },
  {
    id: "price-with-fallback",
    title: { vi: "Gộp hai lời gọi song song có fallback", en: "Combine two parallel calls with a fallback" },
    statement: {
      vi: "Dựng dòng sản phẩm từ hai lời gọi độc lập chạy song song: lấy giá và lấy tồn kho. Kết quả `\"<name>: <price> (<stock> in stock)\"`. Nếu gọi tồn kho lỗi thì hiện `(stock unknown)` chứ không làm hỏng cả trang; nếu gọi giá lỗi thì cả kết quả lỗi. Ví dụ: giá 15000, tồn kho lỗi → `\"pen: 15000 (stock unknown)\"`.",
      en: "Build a product line from two independent calls that run in parallel: one for the price, one for the stock. The result is `\"<name>: <price> (<stock> in stock)\"`. If the stock call fails, show `(stock unknown)` instead of failing the page; if the price call fails, the whole result fails. Example: price 15000, stock call fails → `\"pen: 15000 (stock unknown)\"`.",
    },
    level: "medium",
    topic: "async",
    post: "completablefuture-va-lap-trinh-bat-dong-bo",
    starter: String.raw`import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;

public class Main {
    // Build a product line from two independent remote calls that should run in parallel:
    //   priceCall -> the price, stockCall -> units in stock.
    // Result "<name>: <price> (<stock> in stock)". If the stock call fails, show "(stock unknown)"
    // instead of failing the whole page. If the price call fails, the whole result fails.
    static CompletableFuture<String> productLine(String name, Supplier<Long> priceCall,
                                                 Supplier<Integer> stockCall, Executor ex) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static <T> Supplier<T> failing() { return () -> { throw new IllegalStateException("service down"); }; }

    static String outcome(CompletableFuture<String> f) {
        try { return f.get(5, TimeUnit.SECONDS); }
        catch (ExecutionException e) { return "failed: " + e.getCause().getMessage(); }
        catch (Exception e) { return e.toString(); }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        try (ExecutorService ex = Executors.newFixedThreadPool(4)) {
            check("pen: 15000 (12 in stock)", () -> outcome(productLine("pen", () -> 15000L, () -> 12, ex)));
            check("pen: 15000 (stock unknown)", () -> outcome(productLine("pen", () -> 15000L, failing(), ex)));
            check("failed: service down", () -> outcome(productLine("pen", failing(), () -> 12, ex)));
            // both calls take 300 ms; run in parallel they finish well under 600 ms
            check(true, () -> {
                long t0 = System.nanoTime();
                outcome(productLine("pen", () -> { sleep(300); return 1L; }, () -> { sleep(300); return 1; }, ex));
                return (System.nanoTime() - t0) / 1_000_000 < 550;
            });
        }
        done();
    }
    static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
}
`,
    solution: String.raw`import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;

public class Main {
    // Build a product line from two independent remote calls that should run in parallel:
    //   priceCall -> the price, stockCall -> units in stock.
    // Result "<name>: <price> (<stock> in stock)". If the stock call fails, show "(stock unknown)"
    // instead of failing the whole page. If the price call fails, the whole result fails.
    static CompletableFuture<String> productLine(String name, Supplier<Long> priceCall,
                                                 Supplier<Integer> stockCall, Executor ex) {
        CompletableFuture<Long> price = CompletableFuture.supplyAsync(priceCall, ex);
        CompletableFuture<String> stock = CompletableFuture.supplyAsync(stockCall, ex)
                .thenApply(n -> "(" + n + " in stock)")
                .exceptionally(e -> "(stock unknown)");            // degrade only this part
        return price.thenCombine(stock, (p, s) -> name + ": " + p + " " + s);
    }

    static <T> Supplier<T> failing() { return () -> { throw new IllegalStateException("service down"); }; }

    static String outcome(CompletableFuture<String> f) {
        try { return f.get(5, TimeUnit.SECONDS); }
        catch (ExecutionException e) { return "failed: " + e.getCause().getMessage(); }
        catch (Exception e) { return e.toString(); }
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        try (ExecutorService ex = Executors.newFixedThreadPool(4)) {
            check("pen: 15000 (12 in stock)", () -> outcome(productLine("pen", () -> 15000L, () -> 12, ex)));
            check("pen: 15000 (stock unknown)", () -> outcome(productLine("pen", () -> 15000L, failing(), ex)));
            check("failed: service down", () -> outcome(productLine("pen", failing(), () -> 12, ex)));
            // both calls take 300 ms; run in parallel they finish well under 600 ms
            check(true, () -> {
                long t0 = System.nanoTime();
                outcome(productLine("pen", () -> { sleep(300); return 1L; }, () -> { sleep(300); return 1; }, ex));
                return (System.nanoTime() - t0) / 1_000_000 < 550;
            });
        }
        done();
    }
    static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
}
`,
    hints: {
      vi: [
        "`CompletableFuture.supplyAsync(supplier, executor)` cho từng lời gọi; truyền executor rõ ràng thay vì dùng common pool.",
        "Gắn `.exceptionally(e -> \"(stock unknown)\")` **chỉ** vào nhánh tồn kho, để lỗi của nhánh giá vẫn lan ra.",
        "`price.thenCombine(stock, (p, s) -> ...)` đợi cả hai rồi ghép; hai nhánh đã chạy song song từ lúc `supplyAsync`.",
      ],
      en: [
        "Use `CompletableFuture.supplyAsync(supplier, executor)` for each call; pass the executor explicitly instead of relying on the common pool.",
        "Attach `.exceptionally(e -> \"(stock unknown)\")` to the stock branch **only**, so a failure of the price branch still propagates.",
        "`price.thenCombine(stock, (p, s) -> ...)` waits for both and joins them; both branches started running in parallel at `supplyAsync`.",
      ],
    },
  },
  {
    id: "slow-requests-regex",
    title: { vi: "Lọc request chậm trong log bằng regex", en: "Find slow requests in a log with regex" },
    statement: {
      vi: "Mỗi dòng access log có dạng `2026-11-19T10:00:01Z GET /api/orders/42 status=200 took=135ms`. Trả về `\"METHOD path\"` của các dòng đúng định dạng có thời gian xử lý từ `thresholdMs` trở lên, theo thứ tự input. Bỏ qua dòng sai định dạng (method lạ, thiếu field, có phần thừa). Ví dụ: threshold 500 với dòng `POST /api/orders ... took=820ms` → `[POST /api/orders]`.",
      en: "Each access-log line looks like `2026-11-19T10:00:01Z GET /api/orders/42 status=200 took=135ms`. Return `\"METHOD path\"` for every well-formed line whose duration is at least `thresholdMs`, in input order. Skip malformed lines (unknown method, missing fields, trailing junk). Example: threshold 500 and the line `POST /api/orders ... took=820ms` → `[POST /api/orders]`.",
    },
    level: "medium",
    topic: "regex",
    post: "regex-cu-phap-va-bai-tap",
    starter: String.raw`import java.util.*;
import java.util.regex.*;

public class Main {
    // Access log lines look like:  2026-11-19T10:00:01Z GET /api/orders/42 status=200 took=135ms
    // Return "METHOD path" for every well-formed line whose duration is >= thresholdMs, in input order.
    // Skip lines that do not match the format exactly (wrong method, missing fields, extra junk).
    // Compile the Pattern once, not inside the loop.
    // TODO: declare a static final Pattern with named groups

    static List<String> slowRequests(List<String> lines, int thresholdMs) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static final List<String> LOG = List.of(
            "2026-11-19T10:00:01Z GET /api/orders/42 status=200 took=135ms",
            "2026-11-19T10:00:02Z POST /api/orders status=201 took=820ms",
            "2026-11-19T10:00:03Z GET /health status=200 took=2ms",
            "2026-11-19T10:00:04Z FETCH /api/x status=200 took=999ms",
            "2026-11-19T10:00:05Z GET /api/users status=200 took=500ms extra",
            "2026-11-19T10:00:06Z DELETE /api/orders/7 status=204 took=500ms");

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[POST /api/orders, DELETE /api/orders/7]", () -> slowRequests(LOG, 500));
        check("[GET /api/orders/42, POST /api/orders, DELETE /api/orders/7]", () -> slowRequests(LOG, 100));
        check("[]", () -> slowRequests(LOG, 10_000));
        check("[]", () -> slowRequests(List.of("GET /api status=200 took=900ms"), 1));   // no timestamp
        done();
    }
}
`,
    solution: String.raw`import java.util.*;
import java.util.regex.*;

public class Main {
    // Access log lines look like:  2026-11-19T10:00:01Z GET /api/orders/42 status=200 took=135ms
    // Return "METHOD path" for every well-formed line whose duration is >= thresholdMs, in input order.
    // Skip lines that do not match the format exactly (wrong method, missing fields, extra junk).
    // Compile the Pattern once, not inside the loop.
    static final Pattern LINE = Pattern.compile(
            "^\\S+ (?<method>GET|POST|PUT|PATCH|DELETE) (?<path>/\\S*) status=(?<status>\\d{3}) took=(?<ms>\\d+)ms$");

    static List<String> slowRequests(List<String> lines, int thresholdMs) {
        List<String> out = new ArrayList<>();
        for (String line : lines) {
            Matcher m = LINE.matcher(line);
            if (m.matches() && Long.parseLong(m.group("ms")) >= thresholdMs) {
                out.add(m.group("method") + " " + m.group("path"));
            }
        }
        return out;
    }

    static final List<String> LOG = List.of(
            "2026-11-19T10:00:01Z GET /api/orders/42 status=200 took=135ms",
            "2026-11-19T10:00:02Z POST /api/orders status=201 took=820ms",
            "2026-11-19T10:00:03Z GET /health status=200 took=2ms",
            "2026-11-19T10:00:04Z FETCH /api/x status=200 took=999ms",
            "2026-11-19T10:00:05Z GET /api/users status=200 took=500ms extra",
            "2026-11-19T10:00:06Z DELETE /api/orders/7 status=204 took=500ms");

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[POST /api/orders, DELETE /api/orders/7]", () -> slowRequests(LOG, 500));
        check("[GET /api/orders/42, POST /api/orders, DELETE /api/orders/7]", () -> slowRequests(LOG, 100));
        check("[]", () -> slowRequests(LOG, 10_000));
        check("[]", () -> slowRequests(List.of("GET /api status=200 took=900ms"), 1));   // no timestamp
        done();
    }
}
`,
    hints: {
      vi: [
        "Compile `Pattern` một lần thành hằng `static final`; compile trong vòng lặp là lãng phí.",
        "Named group `(?<ms>\\d+)` rồi `m.group(\"ms\")` dễ đọc hơn đếm số thứ tự group. Giới hạn method bằng alternation `(GET|POST|PUT|PATCH|DELETE)`.",
        "Dùng `matcher.matches()` (khớp cả dòng) chứ không phải `find()`, để dòng có phần thừa ở cuối bị loại.",
      ],
      en: [
        "Compile the `Pattern` once into a `static final` constant; compiling inside the loop is wasteful.",
        "A named group `(?<ms>\\d+)` with `m.group(\"ms\")` reads better than counting group numbers. Restrict the method with an alternation `(GET|POST|PUT|PATCH|DELETE)`.",
        "Use `matcher.matches()` (whole line), not `find()`, so lines with trailing junk are rejected.",
      ],
    },
  },
  {
    id: "nights-between",
    title: { vi: "Đếm số đêm lưu trú theo timezone", en: "Count nights in the right time zone" },
    statement: {
      vi: "Khách đến và đi tại hai thời điểm `Instant` (lưu UTC). Đếm số đêm, tức số lần ngày lịch thay đổi giữa lúc đến và lúc đi **theo timezone của homestay**. Đừng tính từ `Duration`: ở từ 14:00 đến 12:00 hôm sau vẫn là một đêm, và ngày đổi giờ mùa hè chỉ có 23 hoặc 25 tiếng. Ví dụ: đến `2024-06-09T07:00Z`, đi `2024-06-10T05:00Z`, zone `Asia/Ho_Chi_Minh` → `1`.",
      en: "A guest arrives and leaves at two `Instant`s (stored in UTC). Count the nights, i.e. how many calendar dates change between arrival and departure **in the homestay's time zone**. Do not derive it from a `Duration`: staying from 14:00 to 12:00 the next day is still one night, and DST days last 23 or 25 hours. Example: arrive `2024-06-09T07:00Z`, leave `2024-06-10T05:00Z`, zone `Asia/Ho_Chi_Minh` → `1`.",
    },
    level: "medium",
    topic: "datetime",
    post: "datetime-timezone-cho-backend",
    starter: String.raw`import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

public class Main {
    // A guest arrives and leaves at the given instants (stored in UTC). Count the nights stayed,
    // i.e. how many calendar dates change between arrival and departure IN THE HOMESTAY'S time zone.
    // Do not derive it from Duration: a stay from 14:00 to 12:00 is still one night, and DST days are 23h or 25h.
    static long nights(Instant arrival, Instant departure, ZoneId homestayZone) {
        // TODO
        throw new UnsupportedOperationException("TODO");
    }

    static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh"), LA = ZoneId.of("America/Los_Angeles");

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        // 14:00 -> 12:00 next day in Vietnam: only 22 hours, still one night
        check(1, () -> nights(Instant.parse("2024-06-09T07:00:00Z"), Instant.parse("2024-06-10T05:00:00Z"), VN));
        // 23:30 VN on the 9th is 16:30Z; leaving 08:00 VN on the 10th: dates differ only in VN time
        check(1, () -> nights(Instant.parse("2024-06-09T16:30:00Z"), Instant.parse("2024-06-10T01:00:00Z"), VN));
        // Los Angeles, 9 -> 12 March 2024 across the DST change (10 March has 23 hours)
        check(3, () -> nights(Instant.parse("2024-03-09T22:00:00Z"), Instant.parse("2024-03-12T19:00:00Z"), LA));
        // same instants seen from Vietnam fall on 10 March and 13 March
        check(3, () -> nights(Instant.parse("2024-03-09T22:00:00Z"), Instant.parse("2024-03-12T19:00:00Z"), VN));
        check(0, () -> nights(Instant.parse("2024-06-09T02:00:00Z"), Instant.parse("2024-06-09T10:00:00Z"), VN));
        done();
    }
}
`,
    solution: String.raw`import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

public class Main {
    // A guest arrives and leaves at the given instants (stored in UTC). Count the nights stayed,
    // i.e. how many calendar dates change between arrival and departure IN THE HOMESTAY'S time zone.
    // Do not derive it from Duration: a stay from 14:00 to 12:00 is still one night, and DST days are 23h or 25h.
    static long nights(Instant arrival, Instant departure, ZoneId homestayZone) {
        LocalDate in = arrival.atZone(homestayZone).toLocalDate();
        LocalDate out = departure.atZone(homestayZone).toLocalDate();
        return ChronoUnit.DAYS.between(in, out);
    }

    static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh"), LA = ZoneId.of("America/Los_Angeles");

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        // 14:00 -> 12:00 next day in Vietnam: only 22 hours, still one night
        check(1, () -> nights(Instant.parse("2024-06-09T07:00:00Z"), Instant.parse("2024-06-10T05:00:00Z"), VN));
        // 23:30 VN on the 9th is 16:30Z; leaving 08:00 VN on the 10th: dates differ only in VN time
        check(1, () -> nights(Instant.parse("2024-06-09T16:30:00Z"), Instant.parse("2024-06-10T01:00:00Z"), VN));
        // Los Angeles, 9 -> 12 March 2024 across the DST change (10 March has 23 hours)
        check(3, () -> nights(Instant.parse("2024-03-09T22:00:00Z"), Instant.parse("2024-03-12T19:00:00Z"), LA));
        // same instants seen from Vietnam fall on 10 March and 13 March
        check(3, () -> nights(Instant.parse("2024-03-09T22:00:00Z"), Instant.parse("2024-03-12T19:00:00Z"), VN));
        check(0, () -> nights(Instant.parse("2024-06-09T02:00:00Z"), Instant.parse("2024-06-09T10:00:00Z"), VN));
        done();
    }
}
`,
    hints: {
      vi: [
        "Đổi mỗi `Instant` sang ngày địa phương: `instant.atZone(zone).toLocalDate()`.",
        "Số đêm là `ChronoUnit.DAYS.between(checkinDate, checkoutDate)` trên hai `LocalDate`.",
        "Cùng một cặp thời điểm có thể cho ngày khác nhau ở Việt Nam và Los Angeles; vì vậy zone phải là của homestay, không phải của server.",
      ],
      en: [
        "Turn each `Instant` into a local date: `instant.atZone(zone).toLocalDate()`.",
        "The night count is `ChronoUnit.DAYS.between(checkinDate, checkoutDate)` on the two `LocalDate`s.",
        "The same pair of instants can fall on different dates in Vietnam and Los Angeles; that is why the zone must be the homestay's, not the server's.",
      ],
    },
  },
  {
    id: "ttl-cache",
    title: { vi: "Cache-aside có TTL và invalidate", en: "A cache-aside helper with TTL and invalidation" },
    statement: {
      vi: "Viết `TtlCache`: `get(key)` trả giá trị trong cache nếu nó mới hơn `ttlMillis`, ngược lại gọi `loader` (coi như database), lưu kết quả kèm thời điểm hiện tại rồi trả về. `invalidate(key)` xoá entry, dùng sau khi ghi DB. Thời gian lấy từ clock được inject để test chạy ổn định. Ví dụ: TTL 1000 ms, `get` lúc 0 và lúc 999 → DB chỉ bị gọi `1` lần; `get` lúc 1000 → gọi lần 2.",
      en: "Write `TtlCache`: `get(key)` returns the cached value if it is younger than `ttlMillis`, otherwise calls the `loader` (think: the database), stores the result with the current time and returns it. `invalidate(key)` drops the entry, used after a DB write. Time comes from an injected clock so tests are deterministic. Example: TTL 1000 ms, `get` at 0 and at 999 → the DB is hit `1` time; `get` at 1000 → a second hit.",
    },
    level: "medium",
    topic: "cache",
    post: "cache-aside-va-invalidation",
    starter: String.raw`import java.util.*;
import java.util.function.*;

public class Main {
    // A cache-aside helper: get(key) returns the cached value if it is younger than ttlMillis,
    // otherwise calls the loader (think: the database), stores the result with the current time and returns it.
    // invalidate(key) drops an entry, e.g. after the row was updated. Time comes from an injected clock.
    static class TtlCache<K, V> {
        private final long ttlMillis;
        private final LongSupplier clock;
        private final Function<K, V> loader;
        // TODO: storage for value + load time per key

        TtlCache(long ttlMillis, LongSupplier clock, Function<K, V> loader) {
            this.ttlMillis = ttlMillis;
            this.clock = clock;
            this.loader = loader;
        }

        V get(K key) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }

        void invalidate(K key) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    // A fake clock and a fake database that counts how often it is hit.
    static long now = 0;
    static int dbHits = 0;
    static final Map<String, String> DB = new HashMap<>(Map.of("u1", "An", "u2", "Binh"));
    static TtlCache<String, String> fresh() {
        now = 0; dbHits = 0;
        return new TtlCache<>(1000, () -> now, k -> { dbHits++; return DB.get(k); });
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("An An hits=1", () -> {
            TtlCache<String, String> c = fresh();
            String a = c.get("u1"); now = 999; String b = c.get("u1");
            return a + " " + b + " hits=" + dbHits;
        });
        check("hits=2", () -> {
            TtlCache<String, String> c = fresh();
            c.get("u1"); now = 1000; c.get("u1");              // exactly ttl old: expired
            return "hits=" + dbHits;
        });
        check("An Annie hits=2", () -> {
            TtlCache<String, String> c = fresh();
            String a = c.get("u1");
            DB.put("u1", "Annie"); c.invalidate("u1");         // write to DB, then delete from cache
            String b = c.get("u1");
            DB.put("u1", "An");
            return a + " " + b + " hits=" + dbHits;
        });
        check("An Binh hits=2", () -> {
            TtlCache<String, String> c = fresh();
            return c.get("u1") + " " + c.get("u2") + " hits=" + dbHits;   // keys are cached separately
        });
        done();
    }
}
`,
    solution: String.raw`import java.util.*;
import java.util.function.*;

public class Main {
    // A cache-aside helper: get(key) returns the cached value if it is younger than ttlMillis,
    // otherwise calls the loader (think: the database), stores the result with the current time and returns it.
    // invalidate(key) drops an entry, e.g. after the row was updated. Time comes from an injected clock.
    static class TtlCache<K, V> {
        private final long ttlMillis;
        private final LongSupplier clock;
        private final Function<K, V> loader;
        private record Entry<T>(T value, long loadedAt) {}
        private final Map<K, Entry<V>> map = new HashMap<>();

        TtlCache(long ttlMillis, LongSupplier clock, Function<K, V> loader) {
            this.ttlMillis = ttlMillis;
            this.clock = clock;
            this.loader = loader;
        }

        V get(K key) {
            long now = clock.getAsLong();
            Entry<V> e = map.get(key);
            if (e != null && now - e.loadedAt() < ttlMillis) return e.value();   // fresh hit
            V v = loader.apply(key);                                             // miss or expired
            map.put(key, new Entry<>(v, now));
            return v;
        }

        void invalidate(K key) {
            map.remove(key);
        }
    }

    // A fake clock and a fake database that counts how often it is hit.
    static long now = 0;
    static int dbHits = 0;
    static final Map<String, String> DB = new HashMap<>(Map.of("u1", "An", "u2", "Binh"));
    static TtlCache<String, String> fresh() {
        now = 0; dbHits = 0;
        return new TtlCache<>(1000, () -> now, k -> { dbHits++; return DB.get(k); });
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("An An hits=1", () -> {
            TtlCache<String, String> c = fresh();
            String a = c.get("u1"); now = 999; String b = c.get("u1");
            return a + " " + b + " hits=" + dbHits;
        });
        check("hits=2", () -> {
            TtlCache<String, String> c = fresh();
            c.get("u1"); now = 1000; c.get("u1");              // exactly ttl old: expired
            return "hits=" + dbHits;
        });
        check("An Annie hits=2", () -> {
            TtlCache<String, String> c = fresh();
            String a = c.get("u1");
            DB.put("u1", "Annie"); c.invalidate("u1");         // write to DB, then delete from cache
            String b = c.get("u1");
            DB.put("u1", "An");
            return a + " " + b + " hits=" + dbHits;
        });
        check("An Binh hits=2", () -> {
            TtlCache<String, String> c = fresh();
            return c.get("u1") + " " + c.get("u2") + " hits=" + dbHits;   // keys are cached separately
        });
        done();
    }
}
`,
    hints: {
      vi: [
        "Mỗi entry lưu hai thứ: giá trị và thời điểm load. Một `record` private là đủ.",
        "Còn hạn khi `now - loadedAt < ttl`; đúng bằng TTL là hết hạn.",
        "Sau khi ghi DB thì **xoá** cache thay vì cập nhật cache, như bài viết phân tích; lần đọc sau sẽ tự load lại.",
      ],
      en: [
        "Each entry holds two things: the value and the load time. A private `record` is enough.",
        "An entry is fresh while `now - loadedAt < ttl`; exactly TTL old counts as expired.",
        "After a DB write, **delete** the cache entry instead of updating it, as the post explains; the next read reloads it.",
      ],
    },
  },
  {
    id: "token-bucket",
    title: { vi: "Rate limiter token bucket", en: "Token bucket rate limiter" },
    statement: {
      vi: "Một xô chứa tối đa `capacity` token và được nạp `ratePerSec` token mỗi giây (có thể là số lẻ). `tryAcquire(nowMillis)` lấy một token nếu còn và trả `true`, không thì trả `false`. Xô bắt đầu đầy; thời gian được truyền vào để test ổn định. Chỉ lưu hai số: số token và thời điểm nạp gần nhất. Ví dụ: capacity 3, rate 1, bốn request cùng lúc t = 0 → `[true, true, true, false]`.",
      en: "A bucket holds at most `capacity` tokens and refills `ratePerSec` tokens per second (fractions allowed). `tryAcquire(nowMillis)` takes a token if one is available and returns `true`, otherwise `false`. The bucket starts full; time is passed in so tests are deterministic. Store only two numbers: the token count and the last refill time. Example: capacity 3, rate 1, four requests at t = 0 → `[true, true, true, false]`.",
    },
    level: "medium",
    topic: "rate-limiting",
    post: "rate-limiting-thuat-toan-va-redis",
    starter: String.raw`import java.util.*;

public class Main {
    // A bucket holds at most capacity tokens and refills ratePerSec tokens per second (fractions allowed).
    // tryAcquire(nowMillis) takes one token if available and returns true, otherwise false.
    // The bucket starts full. Time is passed in so tests are deterministic (in production: inject a Clock).
    // Store only two numbers: the current tokens and the time of the last refill.
    static class TokenBucket {
        private final long capacity;
        private final double ratePerSec;
        // TODO: state

        TokenBucket(long capacity, double ratePerSec, long nowMillis) {
            this.capacity = capacity;
            this.ratePerSec = ratePerSec;
            // TODO: initialise the state
        }

        boolean tryAcquire(long nowMillis) {
            // TODO
            throw new UnsupportedOperationException("TODO");
        }
    }

    // Run requests at the given times (ms) against a fresh bucket created at t=0.
    static List<Boolean> run(long capacity, double rate, long... times) {
        TokenBucket b = new TokenBucket(capacity, rate, 0);
        List<Boolean> out = new ArrayList<>();
        for (long t : times) out.add(b.tryAcquire(t));
        return out;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[true, true, true, false]", () -> run(3, 1, 0, 0, 0, 0));            // burst up to capacity
        check("[true, false, true]", () -> run(1, 1, 0, 500, 1000));                // one token per second
        check("[true, true, false]", () -> run(2, 1, 0, 0, 0));
        check("[true, true, true, true, false]", () -> run(2, 1, 0, 0, 10_000, 10_000, 10_000));  // a long idle refills only up to capacity
        check("[true, false, true]", () -> run(1, 0.5, 0, 1999, 2000));             // fractional rate
        done();
    }
}
`,
    solution: String.raw`import java.util.*;

public class Main {
    // A bucket holds at most capacity tokens and refills ratePerSec tokens per second (fractions allowed).
    // tryAcquire(nowMillis) takes one token if available and returns true, otherwise false.
    // The bucket starts full. Time is passed in so tests are deterministic (in production: inject a Clock).
    // Store only two numbers: the current tokens and the time of the last refill.
    static class TokenBucket {
        private final long capacity;
        private final double ratePerSec;
        private double tokens;
        private long lastRefillMillis;

        TokenBucket(long capacity, double ratePerSec, long nowMillis) {
            this.capacity = capacity;
            this.ratePerSec = ratePerSec;
            this.tokens = capacity;
            this.lastRefillMillis = nowMillis;
        }

        boolean tryAcquire(long nowMillis) {
            long elapsed = Math.max(0, nowMillis - lastRefillMillis);   // ignore clocks going backwards
            tokens = Math.min(capacity, tokens + elapsed * ratePerSec / 1000.0);
            lastRefillMillis = Math.max(lastRefillMillis, nowMillis);
            if (tokens >= 1) { tokens -= 1; return true; }
            return false;
        }
    }

    // Run requests at the given times (ms) against a fresh bucket created at t=0.
    static List<Boolean> run(long capacity, double rate, long... times) {
        TokenBucket b = new TokenBucket(capacity, rate, 0);
        List<Boolean> out = new ArrayList<>();
        for (long t : times) out.add(b.tryAcquire(t));
        return out;
    }

    // ---- tiny test harness: no need to change anything below ----
    interface Case { Object run() throws Exception; }
    static int passed = 0, total = 0;
    static void check(Object expected, Case actual) {
        total++;
        String e = String.valueOf(expected), a;
        try { a = String.valueOf(actual.run()); }
        catch (Throwable t) { a = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()); }
        if (e.equals(a)) { passed++; System.out.println("OK"); }
        else System.out.println("FAIL expected=" + e + " actual=" + a);
    }
    static void done() { System.out.println("Passed " + passed + "/" + total); }

    public static void main(String[] args) {
        check("[true, true, true, false]", () -> run(3, 1, 0, 0, 0, 0));            // burst up to capacity
        check("[true, false, true]", () -> run(1, 1, 0, 500, 1000));                // one token per second
        check("[true, true, false]", () -> run(2, 1, 0, 0, 0));
        check("[true, true, true, true, false]", () -> run(2, 1, 0, 0, 10_000, 10_000, 10_000));  // a long idle refills only up to capacity
        check("[true, false, true]", () -> run(1, 0.5, 0, 1999, 2000));             // fractional rate
        done();
    }
}
`,
    hints: {
      vi: [
        "Không cần timer chạy nền: mỗi lần có request mới thì nạp bù `elapsedMillis * rate / 1000` token.",
        "Giữ `tokens` là `double` để rate lẻ (0.5 token/giây) vẫn đúng, và chặn trên bằng `Math.min(capacity, ...)`.",
        "Cập nhật thời điểm nạp sau mỗi lần tính. Nếu đồng hồ lùi (`now` nhỏ hơn lần trước) thì coi như không có thời gian trôi qua.",
      ],
      en: [
        "No background timer needed: on each request, top up `elapsedMillis * rate / 1000` tokens.",
        "Keep `tokens` as a `double` so fractional rates (0.5 tokens/second) work, and cap it with `Math.min(capacity, ...)`.",
        "Update the refill time after each calculation. If the clock goes backwards (`now` smaller than last time), treat it as no time passed.",
      ],
    },
  },
];
