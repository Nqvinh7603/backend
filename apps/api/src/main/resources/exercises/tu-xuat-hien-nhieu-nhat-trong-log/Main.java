import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class Main {

    record WordCount(String word, int count) { }

    // K từ xuất hiện nhiều nhất: số lần giảm dần, bằng nhau thì theo từ tăng dần.
    static List<WordCount> topWords(List<String> lines, int k) {
        // TODO
        return List.of();
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        int k = Integer.parseInt(in.readLine().strip());
        List<String> lines = new ArrayList<>();
        String line;
        while ((line = in.readLine()) != null) lines.add(line);
        List<WordCount> top = topWords(lines, k);
        StringBuilder out = new StringBuilder();
        if (top.isEmpty()) out.append("empty\n");
        for (WordCount row : top) out.append(row.word()).append(' ').append(row.count()).append('\n');
        System.out.print(out);
    }
}
