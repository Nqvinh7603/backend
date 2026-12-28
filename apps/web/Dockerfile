# Build context: gốc repo (cần src/content, src/data, src/lib/i18n.ts dùng chung với site cũ).
#   docker build -f apps/web/Dockerfile -t web .
FROM node:26-alpine AS deps
WORKDIR /repo/apps/web
COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:26-alpine AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
COPY src/content/posts ./src/content/posts
COPY src/content/interview ./src/content/interview
COPY src/content/learn ./src/content/learn
COPY src/data ./src/data
COPY src/lib/i18n.ts ./src/lib/i18n.ts
COPY src/lib/taxonomy.ts ./src/lib/taxonomy.ts
# Luyện code: trang dựng từ metadata + đề bài của API (features/practice/server/catalog.ts chỉ đọc hai loại file đó;
# lời giải và test ẩn có trong lớp build này nhưng không vào image chạy).
COPY apps/api/src/main/resources/exercises ./apps/api/src/main/resources/exercises
# Zip mã khởi đầu MiniWallet (/downloads/miniwallet/*.zip) đóng lúc build; mã nguồn không vào image chạy.
COPY projects/miniwallet ./projects/miniwallet
COPY apps/web ./apps/web
# /project/, /practice/<slug>/ và editor của lab đọc danh mục cả lúc chạy: chép riêng phần công khai (chỉ
# exercise.properties + statement.*.md, không Main.java / solution/ / examples/ / hidden/) cho image chạy.
RUN node apps/web/scripts/copy-practice-catalog.mjs apps/api/src/main/resources/exercises /repo/exercises-public
COPY --from=deps /repo/apps/web/node_modules ./apps/web/node_modules
WORKDIR /repo/apps/web
# Luật chuyển tiếp /api/* của Next được ghi lúc build, nên địa chỉ API phải có ở đây (tên service trong compose).
ARG API_ORIGIN=http://api:8080
ENV API_ORIGIN=$API_ORIGIN
# Tên miền công khai (canonical, sitemap, og:image…), ghi vào trang lúc build: apps/web/src/lib/seo.ts.
ARG SITE_URL=https://steelreed.com
ENV SITE_URL=$SITE_URL
RUN npm run build

FROM node:26-alpine AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 CONTENT_DIR=/app/content INTERVIEW_DIR=/app/interview LEARN_DIR=/app/learn EXERCISES_DIR=/app/exercises
WORKDIR /app
# standalone giữ cấu trúc thư mục tính từ gốc repo (outputFileTracingRoot), nên server.js nằm ở apps/web/.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
COPY --from=build --chown=node:node /repo/src/content/posts ./content
COPY --from=build --chown=node:node /repo/src/content/interview ./interview
COPY --from=build --chown=node:node /repo/src/content/learn ./learn
COPY --from=build --chown=node:node /repo/exercises-public ./exercises
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]
