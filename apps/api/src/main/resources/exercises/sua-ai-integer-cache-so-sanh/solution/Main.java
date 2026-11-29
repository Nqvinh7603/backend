import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Map;

public class Main {

    // Điểm thưởng của từng ví.
    static final Map<String, Integer> points = new HashMap<>();

    static boolean samePoints(String a, String b) {
        Integer left = points.get(a);
        Integer right = points.get(b);
        // Sửa: `==` trên hai Integer so địa chỉ đối tượng. Integer.valueOf chỉ dùng lại đối tượng cho -128..127
        // (Integer cache), nên 1000 == 1000 là false. So giá trị bằng equals (hoặc Objects.equals, hay intValue).
        return left != null && left.equals(right);
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.trim().split("\\s+");
            switch (parts[0]) {
                case "set" -> points.put(parts[1], Integer.parseInt(parts[2]));
                case "add" -> points.merge(parts[1], Integer.parseInt(parts[2]), Integer::sum);
                case "same" -> out.append(samePoints(parts[1], parts[2]) ? "YES" : "NO").append('\n');
                default -> throw new IllegalArgumentException(line);
            }
        }
        System.out.print(out);
    }
}
