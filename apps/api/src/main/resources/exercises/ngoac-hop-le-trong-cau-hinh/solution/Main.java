import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayDeque;
import java.util.Deque;

public class Main {

    // "ok", "unexpected P" hoặc "unclosed P" (P đếm từ 1).
    static String check(String line) {
        Deque<Integer> open = new ArrayDeque<>();
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '(' || c == '[' || c == '{') {
                open.push(i);
                continue;
            }
            char wanted = switch (c) {
                case ')' -> '(';
                case ']' -> '[';
                case '}' -> '{';
                default -> 0;
            };
            if (wanted == 0) continue;
            if (open.isEmpty() || line.charAt(open.peek()) != wanted) return "unexpected " + (i + 1);
            open.pop();
        }
        return open.isEmpty() ? "ok" : "unclosed " + (open.peek() + 1);
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        int n = Integer.parseInt(in.readLine().strip());
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < n; i++) {
            String line = in.readLine();
            out.append(check(line == null ? "" : line)).append('\n');
        }
        System.out.print(out);
    }
}
