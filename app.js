'use strict';

const FREE_LIMIT = 3;
const PREVIEW_COUNT = 4;
const $ = (id) => document.getElementById(id);
let license = null; // { exp: время окончания в секундах }

// localStorage может быть недоступен, поэтому всё через try
const memory = {};
function load(name) {
  try { return localStorage.getItem(name) ?? memory[name] ?? null; }
  catch { return memory[name] ?? null; }
}
function save(name, value) {
  memory[name] = String(value);
  try { localStorage.setItem(name, value); } catch {}
}

// Текущее время. Перевод часов назад не продлевает ключ.
function now() {
  const t = Math.max(Math.floor(Date.now() / 1000), Number(load('lastSeen')) || 0);
  save('lastSeen', t);
  return t;
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

// Возвращает данные ключа или бросает ошибку с понятным текстом
async function checkKey(key) {
  if (!window.PUBLIC_KEY) throw new Error('Продавец ещё не настроил ключи.');
  const parts = key.split('.');
  if (parts.length !== 2) throw new Error('Неверный ключ.');
  let ok = false;
  let data = null;
  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk', window.PUBLIC_KEY, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' }, publicKey,
      fromBase64Url(parts[1]), new TextEncoder().encode(parts[0]));
    if (ok) data = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
  } catch { ok = false; }
  if (!ok || data.app !== 'cenniki' || !Number.isFinite(data.exp)) throw new Error('Неверный ключ.');
  if (data.exp <= now()) throw new Error('Срок ключа закончился.');
  return data;
}

function hasLicense() {
  if (license && license.exp <= now()) license = null;
  return license !== null;
}

function items() {
  return $('list').value.split('\n').map((line) => {
    const i = line.lastIndexOf(';');
    if (i < 0) return null;
    const name = line.slice(0, i).trim();
    const price = line.slice(i + 1).trim();
    return name && price ? { name, price } : null;
  }).filter(Boolean);
}

function element(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text; // textContent не выполняет чужой код
  return el;
}

function render(all) {
  const list = items();
  const shown = all ? list : list.slice(0, PREVIEW_COUNT);
  $('sheet').replaceChildren(...shown.map((item) => {
    const tag = element('div', '');
    tag.className = 'tag';
    tag.append(element('small', $('shop').value), element('span', item.name), element('b', item.price + ' ₽'));
    return tag;
  }));
}

function used() { return Number(load('used')) || 0; }

function showStatus() {
  const total = items().length;
  if (hasLicense()) {
    const date = new Date(license.exp * 1000).toLocaleDateString('ru-RU');
    $('status').textContent = `Ключ действует до ${date}. Товаров: ${total}.`;
  } else {
    const left = Math.max(FREE_LIMIT - used(), 0);
    $('status').textContent = `Бесплатных печатей: ${left} из ${FREE_LIMIT}. Товаров: ${total}, на экране первые ${PREVIEW_COUNT}.`;
  }
}

function refresh() {
  document.body.classList.remove('allowed');
  render(hasLicense());
  showStatus();
}

$('print').addEventListener('click', () => {
  if (items().length === 0) {
    $('status').textContent = 'Добавьте хотя бы одну строку вида «название; цена».';
    return;
  }
  if (!hasLicense()) {
    if (used() >= FREE_LIMIT) {
      $('status').textContent = 'Бесплатный лимит закончился. Введите ключ.';
      return;
    }
    save('used', used() + 1);
  }
  render(true);
  document.body.classList.add('allowed');
  showStatus();
  window.print();
});

$('activate').addEventListener('click', async () => {
  const key = $('key').value.replace(/\s/g, '');
  try {
    license = await checkKey(key);
    save('key', key);
    $('keyMsg').textContent = 'Ключ принят.';
  } catch (error) {
    $('keyMsg').textContent = error.message;
  }
  refresh();
});

$('list').addEventListener('input', () => { save('list', $('list').value); refresh(); });
$('shop').addEventListener('input', () => { save('shop', $('shop').value); refresh(); });

(async function start() {
  if (load('list') !== null) $('list').value = load('list');
  if (load('shop') !== null) $('shop').value = load('shop');
  const key = load('key');
  if (key) {
    try { license = await checkKey(key); }
    catch (error) { $('keyMsg').textContent = error.message; }
  }
  refresh();
})();
