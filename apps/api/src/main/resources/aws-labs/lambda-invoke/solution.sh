set -e
# The function's identity: the Lambda service may assume it.
aws iam create-role --role-name lambda-basic --assume-role-policy-document '{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "lambda.amazonaws.com" },
    "Action": "sts:AssumeRole"
  }]
}' >/dev/null

cat > app.py <<'PY'
def handler(event, context):
    return {"n": event["n"] + 1}
PY
zip -q fn.zip app.py

aws lambda create-function --function-name add-one --runtime python3.12 --handler app.handler \
  --role arn:aws:iam::000000000000:role/lambda-basic --zip-file fileb://fn.zip >/dev/null

# A new function is Pending for a moment.
aws lambda wait function-active-v2 --function-name add-one

aws lambda invoke --function-name add-one --cli-binary-format raw-in-base64-out \
  --payload '{"n": 1}' out.json
cat out.json
