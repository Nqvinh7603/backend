import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class Main {

    // Phút tính từ 00:00.
    record Window(int start, int end) { }

    // Gộp các khung chồng nhau hoặc chạm nhau, trả về tăng dần theo start.
    static List<Window> merge(List<Window> windows) {
        // TODO
        return windows;
    }

    static int parse(String time) {
        String[] parts = time.split(":");
        return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
    }

    static String format(int minutes) {
        return String.format("%02d:%02d", minutes / 60, minutes % 60);
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        List<Window> windows = new ArrayList<>();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] p = line.strip().split("\\s+");
            windows.add(new Window(parse(p[0]), parse(p[1])));
        }
        StringBuilder out = new StringBuilder();
        int total = 0;
        for (Window window : merge(windows)) {
            out.append(format(window.start())).append(' ').append(format(window.end())).append('\n');
            total += window.end() - window.start();
        }
        out.append("total ").append(total).append('\n');
        System.out.print(out);
    }
}
