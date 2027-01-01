import type { Locale } from "@/lib/i18n";

// Trang Chuẩn bị máy (/courses/setup/): Markdown cho từng hệ điều hành, dựng bằng renderChapter như bài học.
// Lệnh Linux đã chạy trong Ubuntu 24.04 ngày 26/12/2026; lệnh macOS đã kiểm tên gói trên Homebrew. Phần Windows lấy từ tài liệu
// của Microsoft và Docker, chưa chạy trên máy Windows thật: trang nói thẳng điều đó.
export const SETUP_OS = ["windows", "macos", "linux"] as const;
export type SetupOs = (typeof SETUP_OS)[number];

const LINUX_BASE = `\`\`\`bash
sudo apt update
sudo apt install -y openjdk-25-jdk git gh curl unzip python3
\`\`\``;

const DOCKER_LINUX = `\`\`\`bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
\`\`\``;

const AWS_LINUX = `\`\`\`bash
# AWS CLI
curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-$(uname -m).zip" -o awscliv2.zip
unzip -q awscliv2.zip && sudo ./aws/install

# Session Manager plugin (ARM: ubuntu_arm64)
curl -fsSL "https://s3.amazonaws.com/session-manager-downloads/plugin/latest/ubuntu_64bit/session-manager-plugin.deb" -o ssm.deb
sudo dpkg -i ssm.deb

# Terraform
sudo apt install -y gpg lsb-release wget
wget -qO - https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor -o /usr/share/keyrings/hashicorp-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/hashicorp-archive-keyring.gpg] https://apt.releases.hashicorp.com $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/hashicorp.list
sudo apt update && sudo apt install -y terraform
\`\`\``;

const MAC_BASE = `\`\`\`bash
brew install --cask temurin@25 docker-desktop
brew install git gh
\`\`\``;

const MAC_AWS = `\`\`\`bash
brew install awscli hashicorp/tap/terraform
brew install --cask session-manager-plugin
\`\`\``;

const WSL = `\`\`\`powershell
wsl --install
\`\`\``;

// Cũng hiện ở ô cài đặt của trang danh sách khoá.
export const CHECK_COMMANDS = `java -version                 # 25
docker run --rm hello-world   # Hello from Docker!
docker compose version        # v2
git --version                 # 2.28+`;
const CHECK = `\`\`\`bash\n${CHECK_COMMANDS}\n\`\`\``;

const CHECK_AWS = `\`\`\`bash
aws --version                      # 2.32+
session-manager-plugin --version
terraform version                  # 1.11+
gh auth login
\`\`\``;

const vi: Record<SetupOs, string> = {
  windows: `Trên Windows, học trong **WSL**: một Ubuntu chạy ngay trong Windows. Script chấm bài viết cho Linux nên chạy được luôn. Phần này theo tài liệu của Microsoft và Docker, chúng mình chưa chạy trên máy Windows thật.

## 1. Bật WSL

Mở PowerShell bằng quyền quản trị:

${WSL}

Khởi động lại máy, mở **Ubuntu** trong menu Start, đặt tên và mật khẩu. Từ đây mọi lệnh đều gõ trong cửa sổ Ubuntu.

## 2. JDK, Git và Docker

Trong Ubuntu:

${LINUX_BASE}

Docker: cài [Docker Desktop cho Windows](https://docs.docker.com/desktop/setup/install/windows-install/), chọn WSL 2. Mở **Settings → Resources → WSL integration**, bật dòng Ubuntu.

## 3. Kiểm tra

${CHECK}

Để code trong \`~/code\` của Ubuntu, không để ở \`/mnt/c\`, đọc ghi ở đó chậm hơn nhiều. IntelliJ và VS Code đều mở được thư mục trong WSL.

## 4. Chỉ khi học tới chương AWS

Dùng cho chương 11 tới 14 của khoá ví điện tử:

${AWS_LINUX}

${CHECK_AWS}
`,
  macos: `Cần [Homebrew](https://brew.sh). Chạy được cả máy Intel và Apple Silicon.

## 1. JDK, Git và Docker

${MAC_BASE}

Mở Docker Desktop một lần và chờ nó báo đang chạy.

## 2. Kiểm tra

${CHECK}

\`java -version\` ra số khác 25 thì máy có nhiều JDK. Chọn bản 25 cho cửa sổ đang mở:

\`\`\`bash
export JAVA_HOME=$(/usr/libexec/java_home -v 25)
\`\`\`

## 3. Chỉ khi học tới chương AWS

Dùng cho chương 11 tới 14 của khoá ví điện tử:

${MAC_AWS}

${CHECK_AWS}
`,
  linux: `Lệnh dưới đây cho Ubuntu 24.04. Bản khác thì đổi \`apt\` theo bản của bạn.

## 1. JDK và Git

${LINUX_BASE}

## 2. Docker

${DOCKER_LINUX}

Đăng xuất rồi đăng nhập lại, để dùng \`docker\` không cần \`sudo\`.

## 3. Kiểm tra

${CHECK}

## 4. Chỉ khi học tới chương AWS

Dùng cho chương 11 tới 14 của khoá ví điện tử:

${AWS_LINUX}

${CHECK_AWS}
`,
};

const en: Record<SetupOs, string> = {
  windows: `On Windows, work inside **WSL**: an Ubuntu that runs in Windows. The grading scripts are written for Linux, so they run as they are. This part follows the Microsoft and Docker documentation; we have not run it on a real Windows machine.

## 1. Turn on WSL

Open PowerShell as administrator:

${WSL}

Restart, open **Ubuntu** from the Start menu, choose a user name and password. From here on, type every command in the Ubuntu window.

## 2. JDK, Git and Docker

In Ubuntu:

${LINUX_BASE}

Docker: install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) with WSL 2. Open **Settings → Resources → WSL integration** and turn on Ubuntu.

## 3. Check

${CHECK}

Keep your code in \`~/code\` inside Ubuntu, not in \`/mnt/c\`, which is much slower. IntelliJ and VS Code both open folders in WSL.

## 4. Only when you reach the AWS chapters

For chapters 11 to 14 of the e-wallet course:

${AWS_LINUX}

${CHECK_AWS}
`,
  macos: `You need [Homebrew](https://brew.sh). Intel and Apple Silicon both work.

## 1. JDK, Git and Docker

${MAC_BASE}

Open Docker Desktop once and wait until it says it is running.

## 2. Check

${CHECK}

If \`java -version\` is not 25, you have several JDKs. Pick 25 for the current window:

\`\`\`bash
export JAVA_HOME=$(/usr/libexec/java_home -v 25)
\`\`\`

## 3. Only when you reach the AWS chapters

For chapters 11 to 14 of the e-wallet course:

${MAC_AWS}

${CHECK_AWS}
`,
  linux: `These commands are for Ubuntu 24.04. On another distribution, replace \`apt\` with yours.

## 1. JDK and Git

${LINUX_BASE}

## 2. Docker

${DOCKER_LINUX}

Sign out and in again to use \`docker\` without \`sudo\`.

## 3. Check

${CHECK}

## 4. Only when you reach the AWS chapters

For chapters 11 to 14 of the e-wallet course:

${AWS_LINUX}

${CHECK_AWS}
`,
};

export const setupGuide = (locale: Locale) => (locale === "vi" ? vi : en);
export const SETUP_TEXT = {
  vi: { title: "Chuẩn bị máy", lead: "Làm một lần, dùng cho mọi khoá. Riêng khoá Git chỉ cần Git, chương 1 của khoá đó đã hướng dẫn.", description: "Cài JDK 25, Docker, Git và công cụ AWS trên Windows, macOS và Linux để học các khoá backend của SteelReed.", pick: "Hệ điều hành", back: "Khoá học", os: { windows: "Windows", macos: "macOS", linux: "Linux" } },
  en: { title: "Set up your machine", lead: "Do it once for every course. The Git course only needs Git, and its chapter 1 covers that.", description: "Install JDK 25, Docker, Git and the AWS tools on Windows, macOS and Linux for the SteelReed backend courses.", pick: "Operating system", back: "Courses", os: { windows: "Windows", macos: "macOS", linux: "Linux" } },
};
