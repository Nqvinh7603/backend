// Trang đã đổi tên miền: giữ nguyên đường dẫn và query khi chuyển sang backend.vinhnq.com.
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.hostname = "backend.vinhnq.com";
    return Response.redirect(url.toString(), 301);
  },
};
