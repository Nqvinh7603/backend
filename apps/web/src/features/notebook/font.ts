import { Patrick_Hand } from "next/font/google";

// Chữ viết tay cho tiêu đề Sổ tay (chỉ tiêu đề, số khối và tên trang; thân giữ Inter). Patrick Hand có subset vietnamese
// (đã kiểm trong font-data của next/font: latin, latin-ext, vietnamese). Chỉ tải ở trang Sổ tay.
export const handFont = Patrick_Hand({
  weight: "400",
  subsets: ["latin", "vietnamese"],
  variable: "--font-hand",
  display: "swap",
});
