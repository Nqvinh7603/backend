"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

// Vẽ mã QR ngay trong trình duyệt từ chuỗi VietQR do API dựng (không gọi dịch vụ QR bên ngoài: chuỗi có số tài khoản).
// Mức sửa lỗi M, viền 4 ô như chuẩn; SVG co giãn theo khung, nền trắng cả ở giao diện tối để app ngân hàng quét được.
export function QrCode({ payload, label, size = 232 }: { payload: string; label: string; size?: number }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(payload, "Byte");
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
  }, [payload]);
  return <div role="img" aria-label={label} className="bg-white p-2 [&_svg]:block [&_svg]:h-full [&_svg]:w-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
