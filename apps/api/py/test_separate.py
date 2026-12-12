"""実行: uv run python test_separate.py"""

from separate import from_first_sung


def n(start, end):
    return {"pitch": 60, "start": start, "end": end}


intro, lead_in, chorus, confirmed = n(1.0, 1.5), n(3.0, 3.2), n(3.3, 3.6), n(3.7, 4.0)
notes = [intro, lead_in, chorus, confirmed]
# GAP 未満の間隔で続く音（chorus）はさかのぼり、GAP 以上空いたところ（intro の後）で止まる
assert from_first_sung(notes, [confirmed]) == [lead_in, chorus, confirmed]
# confirmed の音が長い音の途中から始まるときは、その長い音を起点にする
assert from_first_sung(notes, [n(3.4, 3.5)]) == [lead_in, chorus, confirmed]
assert from_first_sung(notes, []) == []
assert from_first_sung(notes, [n(9.0, 9.5)]) == []
print("ok")
