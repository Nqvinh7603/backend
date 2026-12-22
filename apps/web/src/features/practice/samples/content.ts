import type { PracticeSample } from "@/features/access/gate";
import type { ReviewCategory, Severity } from "@/features/review-pr/types";
import type { LogEntry } from "@/features/incident-labs/types";

// Bài mẫu mở cho khách của ba loại bài nằm sau cổng đăng nhập (/practice/sample/<loại>/). Hai bài Review PR và Sự cố viết riêng
// cho trang này, không lấy từ bài thật (bài thật thuộc các gói). AWS lab chép đề, code ban đầu và tên điểm chấm của bài 1, bài
// miễn phí duy nhất; không có gợi ý hay lời giải. content.test.ts đối chiếu với apps/api/src/main/resources để không lộ bài khoá.
export type Text = { vi: string; en: string };

export const SAMPLE_TITLES: Record<PracticeSample, Text> = {
  "review-pr": { vi: "Áp mã giảm giá cho giỏ hàng", en: "Apply a coupon to the cart" },
  "incident-labs": { vi: "Khách không tải được ảnh lên", en: "Customers cannot upload photos" },
  "aws-labs": { vi: "S3: bật versioning và chặn truy cập public", en: "S3: turn on versioning and block public access" },
};
export const SAMPLE_MINUTES: Record<PracticeSample, number> = { "review-pr": 5, "incident-labs": 5, "aws-labs": 3 };

export type SampleLine = { kind: "ADD" | "DEL" | "CONTEXT"; text: string };
export type SampleFinding = { id: string; from: number; to: number; category: ReviewCategory; severity: Severity; title: Text; why: Text; fix: string };

const line = (row: string): SampleLine => ({ kind: row[0] === "+" ? "ADD" : row[0] === "-" ? "DEL" : "CONTEXT", text: row.slice(1) });

export const REVIEW_SAMPLE = {
  file: "src/main/java/com/shop/coupon/CouponService.java",
  body: {
    vi: "PR do AI viết. Mô tả của nó: “Trừ mã giảm giá vào tổng giỏ hàng. Mã có giới hạn số lượt dùng, theo phần trăm hoặc số tiền cố định.”",
    en: "An AI wrote this PR. Its description: “Takes the coupon off the cart total. A coupon has a usage limit and is either a percentage or a fixed amount.”",
  } satisfies Text,
  lines: ` @Service
 @RequiredArgsConstructor
 public class CouponService {
 
     private final CouponRepository coupons;
 
+    public BigDecimal apply(String code, BigDecimal total) {
+        Coupon coupon = coupons.findByCode(code).orElseThrow();
+        if (coupon.getUsed() < coupon.getMaxUses()) {
+            coupon.setUsed(coupon.getUsed() + 1);
+            coupons.save(coupon);
+        }
+        BigDecimal discount = coupon.isPercent()
+                ? total.multiply(coupon.getValue()).divide(BigDecimal.valueOf(100))
+                : coupon.getValue();
+        return total.subtract(discount);
+    }
 }`
    .split("\n")
    .map(line),
  findings: [
    {
      id: "limit-ignored",
      from: 9,
      to: 12,
      category: "BUG",
      severity: "HIGH",
      title: { vi: "Mã hết lượt vẫn được giảm giá", en: "A used-up coupon still gives the discount" },
      why: {
        vi: "Câu if chỉ chặn việc tăng bộ đếm. Hết lượt thì code vẫn chạy xuống dưới và trừ tiền như thường.",
        en: "The if only guards the counter. Once the limit is reached, the code below still runs and takes the discount off.",
      },
      fix: `if (coupon.getUsed() >= coupon.getMaxUses()) {
    throw new CouponUsedUpException(code);
}`,
    },
    {
      id: "race",
      from: 9,
      to: 11,
      category: "BUG",
      severity: "HIGH",
      title: { vi: "Hai người cùng dùng lượt cuối", en: "Two customers both take the last use" },
      why: {
        vi: "Đọc used, so sánh, rồi mới ghi. Hai request đọc cùng một số thì cả hai đều qua. Để database so sánh và tăng trong một câu lệnh, 0 dòng đổi nghĩa là hết lượt.",
        en: "It reads used, compares, then writes. Two requests reading the same number both pass. Let the database compare and increment in one statement; 0 rows changed means no uses left.",
      },
      fix: `update coupon set used = used + 1
where code = :code and used < max_uses`,
    },
    {
      id: "negative-total",
      from: 13,
      to: 16,
      category: "BUG",
      severity: "MEDIUM",
      title: { vi: "Tổng tiền có thể âm", en: "The total can go below zero" },
      why: {
        vi: "Mã giảm 100.000đ cho giỏ 60.000đ trả về −40.000đ. Số tiền giảm không được vượt quá tổng.",
        en: "A 100,000đ coupon on a 60,000đ cart returns −40,000đ. The discount must not exceed the total.",
      },
      fix: "return total.subtract(discount.min(total));",
    },
  ] satisfies SampleFinding[],
};

const log = (time: string, level: LogEntry["level"], logger: string, message: string) => ({ time, level, logger, message });

export const INCIDENT_SAMPLE = {
  severity: "SEV2" as const,
  service: "media-service",
  alertAt: "09:42",
  symptom: {
    vi: "Từ 09:40, mọi lần tải ảnh lên đều lỗi 500. Xem ảnh cũ vẫn bình thường.",
    en: "Since 09:40 every photo upload fails with a 500. Viewing old photos still works.",
  } satisfies Text,
  change: {
    vi: "Thay đổi gần nhất: hôm qua bật log DEBUG để tìm một lỗi khác, chưa tắt lại.",
    en: "Latest change: DEBUG logging was turned on yesterday to chase another bug and never turned off.",
  } satisfies Text,
  // Ổ đĩa và RAM theo giờ: số nào đi lên cùng lúc với lỗi thì đáng nghi.
  metrics: {
    times: ["06:00", "07:00", "08:00", "09:00", "09:40"],
    rows: [
      { label: { vi: "Ổ đĩa đã dùng", en: "Disk used" }, values: ["71%", "79%", "87%", "95%", "100%"] },
      { label: { vi: "RAM đã dùng", en: "Memory used" }, values: ["52%", "53%", "52%", "54%", "53%"] },
      { label: { vi: "Lỗi 5xx mỗi phút", en: "5xx per minute" }, values: ["0", "0", "0", "0", "38"] },
    ] satisfies { label: Text; values: string[] }[],
  },
  logs: [
    log("09:39:51", "DEBUG", "c.s.media.ImageCodec", "resize step=3 buffer=8192 photo=81220"),
    log("09:39:51", "DEBUG", "c.s.media.ImageCodec", "resize step=4 buffer=8192 photo=81220"),
    log("09:40:02", "INFO", "c.s.media.UploadController", "upload started photo=81221 size=2.1MB"),
    log("09:40:02", "ERROR", "c.s.media.UploadController", "upload failed photo=81221: java.io.IOException: No space left on device"),
    log("09:40:05", "INFO", "c.s.media.DownloadController", "photo=80114 served in 12 ms"),
    log("09:40:07", "ERROR", "c.s.media.UploadController", "upload failed photo=81222: java.io.IOException: No space left on device"),
  ],
  question: { vi: "Nguyên nhân gốc là gì?", en: "What is the root cause?" } satisfies Text,
  options: [
    {
      id: "heap",
      text: { vi: "Service hết RAM vì ảnh quá lớn", en: "The service ran out of memory on large photos" },
      reply: { vi: "RAM đứng yên quanh 53% suốt buổi sáng, và lỗi trong log là lỗi ghi đĩa.", en: "Memory sat around 53% all morning, and the error in the log is a disk write." },
    },
    {
      id: "disk",
      text: { vi: "File log DEBUG làm đầy ổ đĩa", en: "DEBUG log files filled the disk" },
      reply: { vi: "Đĩa tăng đều 8% mỗi giờ từ khi bật DEBUG. Tới 100% thì không ghi được ảnh mới, còn đọc ảnh cũ vẫn chạy.", en: "The disk grew 8% an hour once DEBUG was on. At 100% new photos cannot be written, while old ones can still be read." },
    },
    {
      id: "network",
      text: { vi: "Mạng tới kho ảnh bị đứt", en: "The network to the photo store dropped" },
      reply: { vi: "Mạng đứt thì xem ảnh cũ cũng lỗi, mà log cho thấy ảnh 80114 vẫn trả về trong 12 ms.", en: "Then old photos would fail too, but the log shows photo 80114 served in 12 ms." },
    },
  ] satisfies { id: string; text: Text; reply: Text }[],
  answer: "disk",
  fix: {
    now: { vi: "Làm ngay: xoá bớt file log cũ để có chỗ trống, đưa mức log về INFO.", en: "Right now: delete old log files to free space, set the level back to INFO." },
    later: { vi: "Để không lặp lại: giới hạn dung lượng log, và báo động khi đĩa tới 80%.", en: "So it does not come back: cap the log size, and alert when the disk reaches 80%." },
    config: `logging:
  level:
    com.shop.media: INFO
  logback:
    rollingpolicy:
      max-file-size: 100MB
      max-history: 7
      total-size-cap: 2GB`,
  },
};

export const AWS_SAMPLE = {
  slug: "s3-versioning",
  task: {
    vi: "Viết lệnh AWS CLI để:\n\n- Tạo bucket `sr-lab-assets`.\n- Bật versioning cho bucket.\n- Bật đủ 4 cờ của Block Public Access: `BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets`.\n\nSandbox đã trỏ sẵn AWS CLI vào AWS giả lập (region `us-east-1`), không cần khoá hay `--endpoint-url`.",
    en: "Write AWS CLI commands to:\n\n- Create the bucket `sr-lab-assets`.\n- Turn on versioning for it.\n- Turn on all 4 Block Public Access flags: `BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets`.\n\nThe sandbox already points the AWS CLI at the emulator (region `us-east-1`): no keys, no `--endpoint-url`.",
  } satisfies Text,
  starter: `# One AWS CLI command per line. The sandbox already points the CLI at the emulator (us-east-1).
aws s3api create-bucket --bucket sr-lab-assets

# TODO: turn on versioning

# TODO: block public access (all 4 flags)
`,
  // Chạy đúng code ban đầu: chỉ điểm đầu đạt.
  checks: [
    { passed: true, title: { vi: "Có bucket sr-lab-assets", en: "Bucket sr-lab-assets exists" } },
    { passed: false, title: { vi: "Versioning đang bật", en: "Versioning is enabled" } },
    { passed: false, title: { vi: "Đủ 4 cờ Block Public Access", en: "All 4 Block Public Access flags" } },
  ] satisfies { passed: boolean; title: Text }[],
};
