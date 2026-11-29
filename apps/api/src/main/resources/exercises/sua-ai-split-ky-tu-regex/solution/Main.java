import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Pattern;

public class Main {

    // Tách một dòng sao kê theo ký tự phân cách của file.
    static String[] fields(String line, String delimiter) {
        // Sửa: split nhận regex, nên `|`, `.`, `*`, `+` bị hiểu là ký tự đặc biệt (`.` khớp mọi ký tự, `*` không biên
        // dịch được). Pattern.quote biến ký tự phân cách thành chuỗi khớp theo nghĩa đen.
        return line.split(Pattern.quote(delimiter));
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String delimiter = in.readLine().strip();
        Map<String, Long> totals = new TreeMap<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = fields(line.strip(), delimiter);
            String account = parts[0].strip();
            long amount = Long.parseLong(parts[1].strip());
            totals.merge(account, amount, Long::sum);
        }
        StringBuilder out = new StringBuilder();
        for (Map.Entry<String, Long> entry : totals.entrySet()) {
            out.append(entry.getKey()).append(' ').append(entry.getValue()).append('\n');
        }
        System.out.print(out);
    }
}
