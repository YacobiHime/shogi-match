# 短い主題（〜は、〜では、〜には、〜も、など）のすぐあとの読点の候補を、行ごとに全部出す。
# yomiyasu の lint は1行に3か所までしか候補を出さないので、推敲で全部を見るときに使う（docs/design/text-polish-design.md の5章）。
# 外すかどうかは1か所ずつ人が決める。この道具は直さない。
# 使い方: python3 scripts/build/polish-commas.py FILE [開始行] [終わり行]
import re, sys
path = sys.argv[1]
lo = int(sys.argv[2]) if len(sys.argv) > 2 else 1
hi = int(sys.argv[3]) if len(sys.argv) > 3 else 10**9
DELIM = set('。、「」『』（）()：:・\n*`|［］[]→！？!?　 ')
PART = re.compile(r'(では|には|からは|までは|へは|とは|にも|でも|は|も)、')
in_code = False
for n, line in enumerate(open(path, encoding='utf-8').read().split('\n'), 1):
    if line.startswith('```'):
        in_code = not in_code
        continue
    if in_code or not (lo <= n <= hi):
        continue
    # バッククォートの中は外す
    masked = re.sub(r'`[^`]*`', lambda m: '\0' * len(m.group(0)), line)
    for m in PART.finditer(masked):
        i = m.start()
        j = i
        while j > 0 and masked[j - 1] not in DELIM and masked[j - 1] != '\0':
            j -= 1
        head = line[j:i]
        if not head or len(head) > 14:
            continue
        print(f"L{n}: …{line[max(0, j - 15):j]}【{line[j:m.end()]}】{line[m.end():m.end() + 40]}")
