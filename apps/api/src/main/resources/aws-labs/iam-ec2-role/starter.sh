# TODO: create the role app-ec2-role; its trust policy lets only ec2.amazonaws.com assume it
aws iam create-role --role-name app-ec2-role --assume-role-policy-document '{
  "Version": "2012-10-17",
  "Statement": []
}'

# TODO: instance profile app-ec2-profile with the role in it
