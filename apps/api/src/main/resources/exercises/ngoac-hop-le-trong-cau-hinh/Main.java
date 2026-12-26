import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayDeque;
import java.util.Deque;

public class Main {

    // "ok", "unexpected P" hoặc "unclosed P" (P đếm từ 1).
    static String check(String line) {
        // TODO
        return "ok";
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
