#!/usr/bin/env python3
"""Выпуск сайта: ставит версии на css/js, обновляет дату в sitemap и собирает архив для хостинга.

    python3 tools/release.py            только проверить ссылки и проставить версии
    python3 tools/release.py site.zip   и собрать архив (лежит вне репозитория)

В архив попадает только то, на что ссылается сайт. Пропавший файл останавливает выпуск.
"""
import hashlib, re, sys, zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOW = datetime.now(timezone(timedelta(hours=3)))  # Москва
SERVICE = ['index.html', '404.html', 'lead.php', '.htaccess', 'robots.txt', 'sitemap.xml', 'favicon.ico', 'google7032dadbb68dad23.html']

read = lambda p: (ROOT / p).read_text(encoding='utf-8')


def write(path, text):
    if text != read(path):
        (ROOT / path).write_text(text, encoding='utf-8')
        print('обновлён', path)


def stamp():
    """Адрес css/js меняется вместе с содержимым, поэтому браузер хранит их год и никогда не показывает старое."""
    html = read('index.html')
    for name in ('assets/site/site.css', 'assets/site/site.js'):
        version = hashlib.sha256((ROOT / name).read_bytes()).hexdigest()[:8]
        html, n = re.subn(re.escape(name) + r'\?v=\w+', f'{name}?v={version}', html)
        if n != 1:
            sys.exit(f'{name}: ожидал одну ссылку в index.html, нашёл {n}')
    write('index.html', html)
    write('sitemap.xml', re.sub(r'<lastmod>[^<]+', f'<lastmod>{NOW:%Y-%m-%d}', read('sitemap.xml')))


def references():
    files = set(SERVICE)
    for page in ('index.html', '404.html', 'assets/site/site.js'):
        files.update(re.findall(r'assets/[\w./-]+\.\w+', read(page)))
    for url in re.findall(r'url\(["\']?([^"\')]+)', read('assets/site/site.css')):
        if not url.startswith(('data:', '#', '%23')):
            files.add(str((ROOT / 'assets/site' / url).resolve().relative_to(ROOT)))
    missing = sorted(f for f in files if not (ROOT / f).is_file())
    if missing:
        sys.exit('нет файлов: ' + ', '.join(missing))
    return sorted(files)


def pack(files, out):
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in files:
            info = zipfile.ZipInfo(f, NOW.timetuple()[:6])
            info.external_attr, info.compress_type = 0o100644 << 16, zipfile.ZIP_DEFLATED
            z.writestr(info, (ROOT / f).read_bytes())
    print(f'{out}: {len(files)} файлов, {Path(out).stat().st_size // 1024} КБ')


if __name__ == '__main__':
    stamp()
    used = references()
    print('файлов на сайте:', len(used))
    if len(sys.argv) > 1:
        pack(used, sys.argv[1])
