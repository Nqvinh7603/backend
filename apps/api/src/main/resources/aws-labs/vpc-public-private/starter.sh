set -e
vpc=$(aws ec2 create-vpc --cidr-block 10.0.0.0/16 \
  --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=lab-vpc}]' \
  --query Vpc.VpcId --output text)
echo "vpc: $vpc"

# TODO: public subnet 10.0.1.0/24 and private subnet 10.0.2.0/24
# TODO: internet gateway, attached to the VPC
# TODO: route table 0.0.0.0/0 -> igw, associated with the public subnet only
# TODO: security group web-sg: inbound TCP 443 from 0.0.0.0/0, nothing else
