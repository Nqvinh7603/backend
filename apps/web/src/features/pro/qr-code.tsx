"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

// Vẽ mã QR ngay trong trình duyệt từ chuỗi VietQR do API dựng (không gọi dịch vụ QR bên ngoài: chuỗi có số tài khoản).
// Mức sửa lỗi M, viền 4 ô như chuẩn; SVG co giãn theo khung, nền trắng cả ở giao diện tối để app ngân hàng quét được.
// "Lưu ảnh QR" (09/12/2026): người mua trên điện thoại không quét được mã trên chính màn hình, nên lưu ảnh rồi mở app
// ngân hàng, quét từ thư viện ảnh. Vẽ lại mã (ô 10px, viền trắng) lên canvas rồi tải PNG; không gửi chuỗi đi đâu.
export async function downloadQrPng(payload: string, fileName: string): Promise<void> {
  const qr = qrcode(0, "M");
  qr.addData(payload, "Byte");
  qr.make();
  const cell = 10;
  const margin = 4;
  const count = qr.getModuleCount();
  const side = (count + margin * 2) * cell;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, side, side);
  context.fillStyle = "#000000";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) context.fillRect((col + margin) * cell, (row + margin) * cell, cell, cell);
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("no image");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function QrCode({ payload, label, size = 232 }: { payload: string; label: string; size?: number }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(payload, "Byte");
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
  }, [payload]);
  return <div role="img" aria-label={label} className="bg-white p-2 [&_svg]:block [&_svg]:h-full [&_svg]:w-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
