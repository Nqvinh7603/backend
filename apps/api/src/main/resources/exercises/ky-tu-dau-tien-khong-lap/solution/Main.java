import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    // Vị trí (từ 0) của ký tự đầu tiên chỉ xuất hiện một lần trong code, hoặc -1.
    static int firstUnique(String code) {
        int[] count = new int[128];
        for (int i = 0; i < code.length(); i++) count[code.charAt(i)]++;
        for (int i = 0; i < code.length(); i++) {
            if (count[code.charAt(i)] == 1) return i;
        }
        return -1;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        int n = Integer.parseInt(in.readLine().strip());
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < n; i++) {
            String line = in.readLine();
            String code = line == null ? "" : line.strip();
            int at = firstUnique(code);
            if (at < 0) out.append("none\n");
            else out.append(code.charAt(at)).append(' ').append(at + 1).append('\n');
        }
        System.out.print(out);
    }
}
