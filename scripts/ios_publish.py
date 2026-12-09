"""Phát hành bản iOS cài qua AltStore, có nút Update trong AltStore.

Lấy IPA mới nhất do CI build (release ios-latest của repo mã nguồn), gắn sẵn máy chủ Supabase
(cloud-config.json), rồi đăng lên release "ios" của repo phát hành cùng nguồn AltStore (altstore.json).

Cần: GH_TOKEN, và LQ_CLOUD_CONFIG (đường dẫn file JSON {url, anonKey}) hoặc LQ_CLOUD_URL + LQ_CLOUD_ANON_KEY.
Chạy: python scripts/ios_publish.py [--copy D:\\altstore-setup\\BT-English-iOS-rieng.ipa]
     [--notes "Ghi chú tiếng Việt" | --notes-file ghi-chu.txt] [--dry-run [--current altstore.json]]
Ghi chú phát hành vào phần thân release "ios" và localizedDescription của bản mới trong altstore.json.
--dry-run: không cần GH_TOKEN, không gọi mạng; in altstore.json dự kiến (so với --current nếu có).
"""

import argparse
import difflib
import json
import os
import plistlib
import re
import shutil
import sys
import tempfile
import urllib.error
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE_REPO = 'lebung/b-t-english'
RELEASES_REPO = 'lebung/b-t-english-releases'
TAG = 'ios'
IPA_NAME = 'BT-English-iOS.ipa'
BUNDLE_ID = 'com.lebung.btenglish'
DL = f'https://github.com/{RELEASES_REPO}/releases/download/{TAG}'


def fail(msg: str) -> None:
    print(f'\n✗ {msg}\n')
    sys.exit(1)


TOKEN = os.environ.get('GH_TOKEN', '').strip()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def gh(method: str, url: str, body=None, headers=None, raw=False):
    full = url if url.startswith('https://') else f'https://api.github.com{url}'
    h = {'authorization': f'Bearer {TOKEN}', 'accept': 'application/vnd.github+json', 'user-agent': 'lq-ios-publish'}
    h.update(headers or {})
    data = body if isinstance(body, (bytes, bytearray)) else (json.dumps(body).encode() if body is not None else None)
    if data is not None and 'content-type' not in h:
        h['content-type'] = 'application/json'
    req = urllib.request.Request(full, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=300) as res:
            out = res.read()
            return out if raw else (json.loads(out) if out else None)
    except urllib.error.HTTPError as e:
        if e.code == 404 and method == 'GET':
            return None
        fail(f'{method} {full.split("?")[0]}: HTTP {e.code} {e.read()[:200]!r}')


def download_asset(asset_api_url: str) -> bytes:
    # Asset chuyển hướng sang máy lưu trữ: lấy Location rồi tải không kèm token
    opener = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(
        asset_api_url,
        headers={'authorization': f'Bearer {TOKEN}', 'accept': 'application/octet-stream', 'user-agent': 'lq'},
    )
    try:
        with opener.open(req, timeout=300) as res:
            return res.read()
    except urllib.error.HTTPError as e:
        if e.code not in (301, 302, 303, 307, 308):
            fail(f'Tải IPA lỗi HTTP {e.code}')
        with urllib.request.urlopen(e.headers['location'], timeout=300) as res:
            return res.read()


def cloud_config() -> dict:
    path = os.environ.get('LQ_CLOUD_CONFIG')
    if path and Path(path).exists():
        c = json.loads(Path(path).read_text(encoding='utf-8'))
    else:
        c = {'url': os.environ.get('LQ_CLOUD_URL'), 'anonKey': os.environ.get('LQ_CLOUD_ANON_KEY')}
    if not c.get('url') or not c.get('anonKey'):
        fail('Thiếu cấu hình máy chủ (LQ_CLOUD_CONFIG hoặc LQ_CLOUD_URL + LQ_CLOUD_ANON_KEY).')
    return {'url': c['url'], 'anonKey': c['anonKey']}


def read_notes(args) -> str:
    # Ghi chú phát hành; rỗng nghĩa là giữ cách cũ
    if args.notes_file:
        p = Path(args.notes_file)
        if not p.exists():
            fail(f'Không thấy file ghi chú: {p}')
        return p.read_text(encoding='utf-8-sig').strip()
    return (args.notes or '').strip()


def build_source(version: str, build: str, size: int, notes: str) -> dict:
    entry = {
        'version': version,
        'buildVersion': build,
        'date': date.today().isoformat(),
        'downloadURL': f'{DL}/{IPA_NAME}',
        'size': size,
        'minOSVersion': '15.0',
    }
    if notes:
        entry['localizedDescription'] = notes
    return {
        'name': 'B&T English',
        'identifier': f'{BUNDLE_ID}.source',
        'subtitle': 'Học tiếng Anh, ISTQB, Java SE 21',
        'iconURL': f'{DL}/icon.png',
        'apps': [
            {
                'name': 'B&T English',
                'bundleIdentifier': BUNDLE_ID,
                'developerName': 'B&T',
                'subtitle': 'Học tiếng Anh, ISTQB, Java SE 21',
                'localizedDescription': 'Ôn từ vựng, luyện ISTQB bằng tiếng Việt, gia sư AI. Đồng bộ với bản máy tính.',
                'iconURL': f'{DL}/icon.png',
                'tintColor': '7C5CFF',
                'versions': [entry],
                'appPermissions': {'entitlements': [], 'privacy': {}},
            }
        ],
        'news': [],
    }


def release_meta(version: str, notes: str) -> dict:
    body = f'Bản iOS {version} cho AltStore. Thêm nguồn: {DL}/altstore.json'
    return {
        'name': f'iOS {version}',
        'body': f'{notes}\n\n{body}' if notes else body,
        'prerelease': True,
    }


def dump(source: dict) -> str:
    return json.dumps(source, ensure_ascii=False, indent=2)


def dry_run(version: str, notes: str, current: str | None) -> None:
    # Chỉ in, không tải IPA, không đăng; build và size là giá trị giữ chỗ
    planned = dump(build_source(version, '<build từ IPA>', 0, notes))
    meta = release_meta(version, notes)
    print(f'> [dry-run] Release {RELEASES_REPO}@{TAG}: {meta["name"]}')
    print('--- body ---')
    print(meta['body'])
    print('--- altstore.json ---')
    if current:
        if not Path(current).exists():
            fail(f'Không thấy file altstore.json để so: {current}')
        old = Path(current).read_text(encoding='utf-8-sig')
        diff = difflib.unified_diff(
            old.splitlines(), planned.splitlines(), fromfile=current, tofile='altstore.json (dự kiến)', lineterm=''
        )
        print('\n'.join(diff) or '(không khác)')
    else:
        print(planned)
    print('\n(dry-run: không tải, không đăng gì)')


def main() -> None:
    ap = argparse.ArgumentParser(description='Phát hành bản iOS qua AltStore')
    ap.add_argument('--copy', metavar='PATH', help='chép IPA đã gắn máy chủ sang đường dẫn này')
    g = ap.add_mutually_exclusive_group()
    g.add_argument('--notes', help='ghi chú phát hành (tiếng Việt)')
    g.add_argument('--notes-file', metavar='PATH', help='file UTF-8 chứa ghi chú phát hành')
    ap.add_argument('--dry-run', action='store_true', help='chỉ in release và altstore.json dự kiến')
    ap.add_argument('--current', metavar='PATH', help='altstore.json hiện có để so khi --dry-run')
    args = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass
    notes = read_notes(args)

    store = (ROOT / 'web' / 'src' / 'store.ts').read_text(encoding='utf-8')
    m = re.search(r"APP_VERSION = '([\d.]+)'", store)
    if not m:
        fail('Không đọc được APP_VERSION trong web/src/store.ts')
    version = m.group(1)

    if args.dry_run:
        dry_run(version, notes, args.current)
        return
    if not TOKEN:
        fail('Chưa có GH_TOKEN.')

    src = gh('GET', f'/repos/{SOURCE_REPO}/releases/tags/ios-latest')
    asset = next((a for a in (src or {}).get('assets', []) if a['name'].endswith('.ipa')), None)
    if not asset:
        fail('Chưa có IPA trong release ios-latest (CI iOS chưa chạy xong?).')
    print(f'> Tải IPA do CI build ({asset["size"]} byte)')
    ipa = download_asset(asset['url'])

    tmp = Path(tempfile.mkdtemp(prefix='lq-ios-'))
    try:
        out = tmp / IPA_NAME
        out.write_bytes(ipa)
        with zipfile.ZipFile(out) as z:
            info = plistlib.loads(z.read('Payload/App.app/Info.plist'))
        if info.get('CFBundleShortVersionString') != version:
            fail(f'IPA trên CI không phải bản {version}: đợi CI build xong commit mới nhất rồi chạy lại.')
        # AltStore so buildVersion của nguồn với CFBundleVersion trong IPA (CI đặt bằng số lần chạy):
        # lệch nhau thì AltStore báo "does not match" và không cài
        build = str(info.get('CFBundleVersion') or version)
        with zipfile.ZipFile(out, 'a', zipfile.ZIP_DEFLATED) as z:
            z.writestr('Payload/App.app/public/cloud-config.json', json.dumps(cloud_config()))
        size = out.stat().st_size
        print(f'> Gắn sẵn máy chủ, bản {version} build {build} ({size} byte)')

        source = build_source(version, build, size, notes)
        (tmp / 'altstore.json').write_text(dump(source), encoding='utf-8')
        shutil.copy(ROOT / 'build' / 'icon.png', tmp / 'icon.png')

        rel = gh('GET', f'/repos/{RELEASES_REPO}/releases/tags/{TAG}')
        meta = release_meta(version, notes)
        if rel:
            rel = gh('PATCH', f'/repos/{RELEASES_REPO}/releases/{rel["id"]}', meta)
        else:
            rel = gh('POST', f'/repos/{RELEASES_REPO}/releases', {'tag_name': TAG, **meta})
        upload = rel['upload_url'].split('{')[0]
        for name, ctype in [(IPA_NAME, 'application/octet-stream'), ('icon.png', 'image/png'), ('altstore.json', 'application/json')]:
            for a in gh('GET', f'/repos/{RELEASES_REPO}/releases/{rel["id"]}/assets?per_page=100') or []:
                if a['name'] == name:
                    gh('DELETE', f'/repos/{RELEASES_REPO}/releases/assets/{a["id"]}')
            gh('POST', f'{upload}?name={name}', (tmp / name).read_bytes(), {'content-type': ctype})
            print(f'  ↑ {name}')

        if args.copy:
            shutil.copy(out, args.copy)
            print(f'> Đã chép sang {args.copy}')
        print(f'\n✓ Đã phát hành iOS {version}. Nguồn AltStore: {DL}/altstore.json')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
