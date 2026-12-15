from app.phone import last_ten, normalize_phone


def test_last_ten_formats():
    assert last_ten("+91 98200 11234") == "9820011234"
    assert last_ten("09820011234") == "9820011234"
    assert last_ten("9820011234") == "9820011234"
    assert normalize_phone("9820011234") == "+919820011234"
