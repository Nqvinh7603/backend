import { LEGAL_PATHS } from "@/features/legal/content";
import { localePath, type Locale } from "@/lib/i18n";

// Điều kiện giao dịch người mua phải đồng ý trước khi đặt (Luật Thương mại điện tử 2025, Điều 12 khoản 1 và Điều 11 khoản 3): mỗi nội
// dung một link tới đúng mục trong Chính sách mua hàng. heading là tên mục ở features/legal/purchase.ts, test giữ hai bên khớp nhau.
const POLICIES: Record<Locale, { label: string; heading: string }[]> = {
  vi: [
    { label: "Giá", heading: "Chính sách giá" },
    { label: "Điều kiện và giới hạn", heading: "Điều kiện và giới hạn" },
    { label: "Thanh toán", heading: "Thanh toán" },
    { label: "Cung cấp dịch vụ", heading: "Cung cấp dịch vụ" },
    { label: "Thứ tự hiển thị", heading: "Thứ tự hiển thị" },
    { label: "Chấm dứt và hoàn tiền", heading: "Chấm dứt dịch vụ và hoàn tiền" },
    { label: "Khiếu nại", heading: "Khiếu nại" },
  ],
  en: [
    { label: "Price", heading: "Price policy" },
    { label: "Conditions and limits", heading: "Conditions and limits" },
    { label: "Payment", heading: "Payment" },
    { label: "Service delivery", heading: "Service delivery" },
    { label: "Display order", heading: "Display order" },
    { label: "Ending and refunds", heading: "Ending the service and refunds" },
    { label: "Complaints", heading: "Complaints" },
  ],
};

const anchor = (heading: string) => heading.toLowerCase().replace(/\s+/g, "-");

export const orderPolicies = (locale: Locale) => POLICIES[locale].map(({ label, heading }) => ({ label, heading, href: `${localePath(locale, LEGAL_PATHS.purchase)}#${anchor(heading)}` }));
