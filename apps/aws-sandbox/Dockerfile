# syntax=docker/dockerfile:1
# Sandbox của AWS lab: aws-emulator + AWS CLI v2 + Terraform + provider aws 5.100 (mirror offline). Mỗi container chạy
# MỘT bài rồi thoát; Docker dựng lại container mới = emulator mới, state trống, khoá mới. Không mạng (network_mode none).
# Thiết kế: apps/aws-sandbox/README.md. Bản emulator ghim theo version + sha256; nâng version là việc có chủ đích.
ARG EMULATOR_VERSION=1.0.1216
ARG EMULATOR_SHA256=787bc433d53a7e495b290b9d244242e2c80f94c077d9a82c01fdc34d1d47a304
ARG AWSCLI_VERSION=2.43.7
ARG AWSCLI_SHA256=392c068dbe744158b8d78b799d45ce2cab314718a59c52ca87f1a023351260c7
ARG TERRAFORM_VERSION=1.9.8
ARG TERRAFORM_SHA256=186e0145f5e5f2eb97cbd785bc78f21bae4ef15119349f6ad4fa535b83b10df8
ARG PROVIDER_VERSION=5.100.0
ARG PROVIDER_SHA256=1589a2266af699cbd5d80737a0fe02e54ec9cf2ca54e7e00ac51c7359056f274

# ---- emulator: cài RPM ở stage riêng, chỉ chép /opt/aws-emulator sang (bỏ lớp RPM 250 MB: ~2.46 GB → ~1.4 GB)
FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal AS emulator
ARG EMULATOR_VERSION
ARG EMULATOR_SHA256
ADD --checksum=sha256:${EMULATOR_SHA256} \
    https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/aws-emulator-${EMULATOR_VERSION}-1-x86_64.rpm /tmp/emu.rpm
RUN rpm -i --nodeps /tmp/emu.rpm && rm /tmp/emu.rpm && /usr/bin/aws-emulator -v

# ---- tools: AWS CLI v2, Terraform, provider aws giải nén sẵn (plugin cache chỉ đọc) + lock file sinh sẵn
FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal AS tools
ARG AWSCLI_VERSION
ARG AWSCLI_SHA256
ARG TERRAFORM_VERSION
ARG TERRAFORM_SHA256
ARG PROVIDER_VERSION
ARG PROVIDER_SHA256
RUN microdnf install -y unzip && microdnf clean all
ADD --checksum=sha256:${AWSCLI_SHA256} https://awscli.amazonaws.com/awscli-exe-linux-x86_64-${AWSCLI_VERSION}.zip /tmp/cli.zip
ADD --checksum=sha256:${TERRAFORM_SHA256} \
    https://releases.hashicorp.com/terraform/${TERRAFORM_VERSION}/terraform_${TERRAFORM_VERSION}_linux_amd64.zip /tmp/tf.zip
ADD --checksum=sha256:${PROVIDER_SHA256} \
    https://releases.hashicorp.com/terraform-provider-aws/${PROVIDER_VERSION}/terraform-provider-aws_${PROVIDER_VERSION}_linux_amd64.zip /tmp/provider.zip
COPY tf/ /opt/tf/
RUN cd /tmp && unzip -q cli.zip && ./aws/install -i /opt/aws-cli -b /opt/bin \
 && unzip -q tf.zip -d /opt/bin \
 && dir=/opt/tf-cache/registry.terraform.io/hashicorp/aws/${PROVIDER_VERSION}/linux_amd64 && mkdir -p "$dir" \
 && unzip -q provider.zip -d "$dir" \
 && cd /opt/tf && TF_CLI_CONFIG_FILE=/opt/tf/terraformrc /opt/bin/terraform init -input=false -no-color -backend=false >/dev/null \
 && test -f /opt/tf/.terraform.lock.hcl && rm -rf /opt/tf/.terraform /tmp/*

# ---- run: amazonlinux tối giản + công cụ cần cho bài (python cho Lambda, zip để đóng gói hàm)
FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal
ARG EMULATOR_VERSION
RUN microdnf install -y util-linux procps-ng python3 zip findutils shadow-utils \
 && microdnf clean all && rm -rf /var/cache/dnf /var/log/* \
 && groupadd -g 1500 sbxio \
 && groupadd -g 62000 emu && useradd -M -d /run/emu -u 62000 -g 62000 -s /sbin/nologin emu \
 && groupadd -g 62001 learner && useradd -M -d /work -u 62001 -g 62001 -s /sbin/nologin learner \
 && groupadd -g 62002 probe && useradd -M -d /run/probe -u 62002 -g 62002 -s /sbin/nologin probe \
 && microdnf remove -y shadow-utils && microdnf clean all \
 && install -d -m 2770 -o 0 -g 1500 /io && mkdir -p /work /run/emu /run/aws /run/probe
COPY --from=emulator /opt/aws-emulator /opt/aws-emulator
RUN ln -s /opt/aws-emulator/bin/aws-emulator /usr/bin/aws-emulator
COPY --from=tools /opt/aws-cli /opt/aws-cli
COPY --from=tools /opt/bin /opt/bin
COPY --from=tools /opt/tf-cache /opt/tf-cache
COPY --from=tools /opt/tf /opt/tf
COPY config.toml /etc/aws-emulator/config.toml
COPY --chmod=0755 worker.sh /opt/worker.sh
# Telemetry tắt ở cả ba chỗ: cờ --telemetry off (worker.sh), biến môi trường, config.toml.
ENV PATH=/opt/bin:/usr/sbin:/usr/bin:/sbin:/bin EMULATOR_TELEMETRY=off EMULATOR_CONFIG=/etc/aws-emulator/config.toml \
    EMULATOR_VERSION=${EMULATOR_VERSION}
# Worker là PID 1, uid 0 nhưng compose chỉ để lại CAP_SETUID/SETGID/KILL: emulator chạy uid 62000, script của học viên
# uid 62001, lệnh chấm uid 62002, không capability, no-new-privileges.
ENTRYPOINT ["/opt/worker.sh"]
