"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

// Vẽ mã QR ngay trong trình duyệt từ chuỗi VietQR do API dựng (không gọi dịch vụ QR bên ngoài: chuỗi có số tài khoản).
// Mức sửa lỗi M, viền trắng 4 ô như chuẩn, nền trắng cả ở giao diện tối để app ngân hàng quét được. Mã là ảnh PNG thật, nên
// trên điện thoại nhấn giữ cũng lưu được, và ảnh trên màn với ảnh lưu về là một.
const CELL = 14;
const MARGIN = 4;

function qrPngUrl(payload: string): string {
  const qr = qrcode(0, "M");
  qr.addData(payload, "Byte");
  qr.make();
  const count = qr.getModuleCount();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = (count + MARGIN * 2) * CELL;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000000";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) context.fillRect((col + MARGIN) * CELL, (row + MARGIN) * CELL, CELL, CELL);
    }
  }
  return canvas.toDataURL("image/png");
}

/** iPhone, iPad (iPad mới tự xưng là Mac, chỉ khác ở màn cảm ứng). */
export function isAppleTouch({ userAgent, maxTouchPoints }: Pick<Navigator, "userAgent" | "maxTouchPoints">): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/**
 * "Lưu ảnh QR": người mua trên điện thoại không quét được mã trên chính màn hình, nên lưu ảnh rồi mở app ngân hàng, chọn ảnh từ
 * thư viện. iPhone tải xuống thì ảnh vào app Tệp, app ngân hàng không thấy (24/12/2026): mở bảng chia sẻ, "Lưu hình ảnh" đưa
 * thẳng vào Ảnh. Dựng file ngay trong cú bấm, không chờ gì: Safari chỉ cho mở bảng chia sẻ ngay sau cú bấm.
 */
export async function saveQrImage(payload: string, fileName: string): Promise<void> {
  const bytes = Uint8Array.from(atob(qrPngUrl(payload).split(",")[1]), (char) => char.charCodeAt(0));
  const file = new File([bytes], fileName, { type: "image/png" });
  if (isAppleTouch(navigator) && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      // Tự đóng bảng chia sẻ thì thôi; lỗi khác thì tải xuống như máy khác.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function QrCode({ payload, label, size = 232 }: { payload: string; label: string; size?: number }) {
  const src = useMemo(() => qrPngUrl(payload), [payload]);
  // eslint-disable-next-line @next/next/no-img-element -- ảnh vẽ tại chỗ (data URL), không có gì để tối ưu.
  return <img src={src} alt={label} width={size} height={size} className="bg-white p-2" />;
}
