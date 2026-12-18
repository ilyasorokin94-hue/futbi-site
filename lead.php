<?php
/*
 * ФУТБИ · приём заявки с footbee.ru.
 * 1) проверка: метод, источник (Origin/Referer), размер, ловушка для ботов, время заполнения, телефон, частота;
 * 2) запись заявки на хостинге (вне www): ~/.futbi/leads/ГГГГ-ММ.jsonl;
 * 3) копии: таблица и Telegram, адреса и ключи только в ~/.futbi/lead-config.php (вне www).
 * Неотправленные копии ждут в очереди и уходят со следующей заявкой.
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');

function out(int $code, array $o): void { http_response_code($code); echo json_encode($o, JSON_UNESCAPED_UNICODE); exit; }
function clean($v, int $max): string {
    $s = is_scalar($v) ? (string)$v : '';
    $s = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $s) ?? '';
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
    return mb_substr($s, 0, $max);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(405, ['success' => false]);

$allowed = ['https://footbee.ru', 'https://www.footbee.ru'];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$referer = $_SERVER['HTTP_REFERER'] ?? '';
$okSource = $origin !== '' ? in_array($origin, $allowed, true)
                           : (bool)preg_match('#^https://(www\.)?footbee\.ru/#', $referer);
if (!$okSource) out(403, ['success' => false]);

$raw = file_get_contents('php://input', false, null, 0, 8192);
$d = json_decode($raw ?: '', true);
if (!is_array($d)) out(400, ['success' => false]);

$base = dirname(__DIR__, 2) . '/.futbi';
$cfgFile = $base . '/lead-config.php';
$cfg = is_file($cfgFile) ? (array)(include $cfgFile) : [];
foreach (['leads', 'rl'] as $dir) if (!is_dir("$base/$dir")) @mkdir("$base/$dir", 0700, true);

// ловушки: скрытое поле заполнено или форма «заполнена» быстрее 2 секунд — молча отвечаем «ок», ничего не пишем
$hp = clean($d['_hp'] ?? '', 50);
$t = (int)($d['_t'] ?? 0);
if ($hp !== '' || $t < 2000) out(200, ['success' => true]);

$phone = clean($d['phone'] ?? '', 40);
$digits = preg_replace('/\D/', '', $phone) ?? '';
if (strlen($digits) === 11 && $digits[0] === '8') $digits = '7' . substr($digits, 1);
if (strlen($digits) === 10) $digits = '7' . $digits;
if (strlen($digits) < 11 || strlen($digits) > 15) out(422, ['success' => false, 'error' => 'phone']);

// частота: не больше 5 заявок за 10 минут с одного адреса
$ip = $_SERVER['HTTP_X_REAL_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '';
$ipHash = substr(hash('sha256', $ip . '|' . ($cfg['salt'] ?? 'futbi')), 0, 16);
$rlFile = "$base/rl/$ipHash";
$now = time();
$hits = array_filter(array_map('intval', explode(',', (string)@file_get_contents($rlFile))), fn($x) => $x > $now - 600);
if (count($hits) >= 5) out(429, ['success' => false]);
$hits[] = $now;
@file_put_contents($rlFile, implode(',', $hits), LOCK_EX);

$slot = $d['slot'] ?? '';
if (is_array($slot)) $slot = implode(', ', array_map('strval', $slot));
$when = $d['when'] ?? '';
$lead = [
    'id' => date('ymd-His') . '-' . bin2hex(random_bytes(2)),
    'time' => date('c'),
    'name' => clean($d['name'] ?? '', 80),
    'phone' => '+' . $digits,
    'age' => clean($d['age'] ?? '', 30),
    'slot' => clean(trim($slot . ($slot && $when ? ' · ' : '') . $when), 160),
    'page' => clean($d['page'] ?? '', 300),
    'source' => clean($d['source'] ?? '', 40) ?: 'сайт',
    'ip' => $ipHash,
];

// повтор того же номера за 2 минуты: не дублируем
$dupFile = "$base/rl/p" . substr(hash('sha256', $digits), 0, 16);
if (is_file($dupFile) && $now - (int)filemtime($dupFile) < 120) out(200, ['success' => true]);
@touch($dupFile);

// 1. запись на хостинге — главное хранилище
$file = "$base/leads/" . date('Y-m') . '.jsonl';
$isNew = !is_file($file);
if (file_put_contents($file, json_encode($lead, JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX) === false) {
    out(500, ['success' => false]);
}
if ($isNew) @chmod($file, 0600);

// 2. копии в таблицу и Telegram; что не ушло — в очередь
function post(string $url, string $body, string $type, int $timeout = 8): bool {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => ['Content-Type: ' . $type],
        CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 4]);
    $res = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if ($res === false || $code >= 400) return false;
    $j = json_decode((string)$res, true);
    return !(is_array($j) && (($j['success'] ?? $j['ok'] ?? true) === false));
}
function toSheet(array $cfg, array $l): bool {
    if (empty($cfg['sheet_url'])) return true;
    return post($cfg['sheet_url'], json_encode($l, JSON_UNESCAPED_UNICODE), 'text/plain;charset=utf-8');
}
// чат для заявок: новый id после перехода группы в супергруппу (tg-chat.txt), иначе из конфига,
// иначе ищем группу, куда добавили бота (getUpdates)
function tgChat(array $cfg, string $base): string {
    $f = "$base/tg-chat.txt";
    if (is_file($f) && ($saved = trim((string)file_get_contents($f))) !== '') return $saved;
    if (!empty($cfg['tg_chat'])) return (string)$cfg['tg_chat'];
    if (empty($cfg['tg_token'])) return '';
    $ch = curl_init('https://api.telegram.org/bot' . $cfg['tg_token'] . '/getUpdates');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6]);
    $r = json_decode((string)curl_exec($ch), true);
    curl_close($ch);
    $found = '';
    foreach (($r['result'] ?? []) as $u) {
        $c = $u['my_chat_member']['chat'] ?? $u['message']['chat'] ?? null;
        if (!$c) continue;
        if (in_array($c['type'] ?? '', ['group', 'supergroup'], true)) $found = (string)$c['id'];
        elseif ($found === '') $found = (string)$c['id'];
    }
    if ($found !== '') { file_put_contents($f, $found, LOCK_EX); @chmod($f, 0600); }
    return $found;
}
function toTelegram(array $cfg, array $l): bool {
    if (empty($cfg['tg_token'])) return true;
    $cfg['tg_chat'] = tgChat($cfg, $GLOBALS['base']);
    if ($cfg['tg_chat'] === '') return false;
    $e = fn($s) => htmlspecialchars((string)$s, ENT_NOQUOTES, 'UTF-8');
    $text = implode("\n", array_filter([
        '⚽️ <b>Заявка с сайта ФУТБИ</b> · ' . date('d.m H:i'),
        'Имя: ' . $e($l['name'] ?: '—'),
        'Телефон: ' . $e($l['phone']),
        $l['age'] ? 'Возраст: ' . $e($l['age']) : '',
        $l['slot'] ? 'Группа / время: ' . $e($l['slot']) : '',
        'Перезвонить и записать на бесплатную пробную.',
    ]));
    $chat = $cfg['tg_chat'];
    for ($try = 0; $try < 2; $try++) {
        $body = json_encode(['chat_id' => $chat, 'text' => $text, 'parse_mode' => 'HTML', 'disable_web_page_preview' => true], JSON_UNESCAPED_UNICODE);
        $ch = curl_init('https://api.telegram.org/bot' . $cfg['tg_token'] . '/sendMessage');
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4]);
        $r = json_decode((string)curl_exec($ch), true);
        curl_close($ch);
        if (($r['ok'] ?? false) === true) return true;
        // группа стала супергруппой: Telegram сообщает новый id, запоминаем его и повторяем
        $to = $r['parameters']['migrate_to_chat_id'] ?? null;
        if (!$to) return false;
        $chat = (string)$to;
        $f = $GLOBALS['base'] . '/tg-chat.txt';
        file_put_contents($f, $chat, LOCK_EX); @chmod($f, 0600);
    }
    return false;
}

$queueFile = "$base/queue.jsonl";
$queue = [];
if (is_file($queueFile)) {
    foreach (file($queueFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        $q = json_decode($line, true);
        if (is_array($q)) $queue[] = $q;
    }
}
$queue[] = ['lead' => $lead, 'sheet' => false, 'tg' => false];
$left = [];
foreach (array_slice($queue, -20) as $i => $q) {
    if (!$q['sheet']) $q['sheet'] = toSheet($cfg, $q['lead']);
    if (!$q['tg']) $q['tg'] = toTelegram($cfg, $q['lead']);
    if (!$q['sheet'] || !$q['tg']) $left[] = json_encode($q, JSON_UNESCAPED_UNICODE);
}
file_put_contents($queueFile, $left ? implode("\n", $left) . "\n" : '', LOCK_EX);
@chmod($queueFile, 0600);

out(200, ['success' => true]);
