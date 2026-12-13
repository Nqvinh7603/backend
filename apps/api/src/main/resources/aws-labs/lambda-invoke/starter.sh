# TODO: role lambda-basic (trusted by lambda.amazonaws.com)

cat > app.py <<'PY'
def handler(event, context):
    # TODO: return {"n": event["n"] + 1}
    return {}
PY
zip -q fn.zip app.py

# TODO: create the function add-one (python3.12, app.handler), wait until Active, invoke it
