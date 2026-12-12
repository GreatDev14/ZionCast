import json, os, subprocess, sys, urllib.request

VER = '1.7.16'
TAG = 'v' + VER
REPO = 'GreatDev14/ZionCast'

p = subprocess.Popen(['git', 'credential', 'fill'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
out, _ = p.communicate(input='url=https://github.com/%s.git\n' % REPO)
token = next((l.split('=', 1)[1].strip() for l in out.splitlines() if l.startswith('password=')), None)
if not token:
    sys.exit('No GitHub token')
H = {'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'User-Agent': 'ZionCast-Release-Tool'}

body = """## ZionCast v1.7.16

- New **Fade** toggle in the camera toolbar: crossfade when switching cameras, or turn it off for an instant cut. Clicking a camera always switches. Setting is remembered.
"""
req = urllib.request.Request('https://api.github.com/repos/%s/releases' % REPO, method='POST', headers=H,
    data=json.dumps({'tag_name': TAG, 'target_commitish': 'main', 'name': 'ZionCast %s - Camera Fade Toggle' % VER, 'body': body}).encode())
rel = json.loads(urllib.request.urlopen(req).read())
upload = rel['upload_url'].split('{')[0]

for name in ['ZionCast-Setup-%s.exe' % VER, 'ZionCast-Setup-%s.exe.blockmap' % VER]:
    path = os.path.join('dist', name)
    with open(path, 'rb') as f:
        data = f.read()
    h = dict(H); h['Content-Type'] = 'application/octet-stream'
    r = urllib.request.Request(upload + '?name=' + name, data=data, method='POST', headers=h)
    urllib.request.urlopen(r, timeout=1800).read()
    print('uploaded', name)
print(rel['html_url'])
