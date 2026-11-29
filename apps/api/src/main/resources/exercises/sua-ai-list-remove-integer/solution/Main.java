import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

public class Main {

    static final List<Integer> freeHours = new ArrayList<>();

    static boolean book(int hour) {
        if (!freeHours.contains(hour)) {
            return false;
        }
        // Sửa: remove(int) xoá theo vị trí, không theo giá trị. Lúc đầu giờ H nằm ở vị trí H nên trông như đúng, xoá
        // một lần là các phần tử dồn lên và lệch. Truyền Integer để gọi remove(Object).
        freeHours.remove(Integer.valueOf(hour));
        return true;
    }

    public static void main(String[] args) throws IOException {
        for (int h = 0; h < 24; h++) {
            freeHours.add(h);
        }
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            if (parts[0].equals("book")) {
                int hour = Integer.parseInt(parts[1]);
                out.append(book(hour) ? "booked " : "taken ").append(hour).append('\n');
            } else {
                out.append("free");
                for (int h : freeHours) {
                    out.append(' ').append(h);
                }
                out.append('\n');
            }
        }
        System.out.print(out);
    }
}
