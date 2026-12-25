'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const privateFile = path.join(__dirname, 'private.json');
const publicFile = path.join(__dirname, 'public.js');
const command = process.argv[2];

function writePublic(privateJwk) {
  const { kty, crv, x, y } = privateJwk; // секретная часть d сюда не попадает
  fs.writeFileSync(publicFile, 'window.PUBLIC_KEY = ' + JSON.stringify({ kty, crv, x, y }) + ';\n');
}

if (command === 'init') {
  let jwk;
  if (fs.existsSync(privateFile)) {
    jwk = JSON.parse(fs.readFileSync(privateFile, 'utf8'));
    console.log('private.json уже есть, оставляю его.');
  } else {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    jwk = privateKey.export({ format: 'jwk' });
    fs.writeFileSync(privateFile, JSON.stringify(jwk, null, 2));
    console.log('Создан private.json. Сохрани копию и никому не отправляй.');
  }
  writePublic(jwk);
  console.log('Создан public.js.');
} else if (/^[1-9]\d{0,3}$/.test(command || '')) {
  if (!fs.existsSync(privateFile)) {
    console.log('Сначала выполни: node keygen.js init');
    process.exit(1);
  }
  const jwk = JSON.parse(fs.readFileSync(privateFile, 'utf8'));
  const data = {
    app: 'cenniki',
    exp: Math.floor(Date.now() / 1000) + Number(command) * 86400,
    id: crypto.randomBytes(4).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(data)).toString('base64url');
  const signature = crypto.sign('sha256', Buffer.from(body), {
    key: crypto.createPrivateKey({ key: jwk, format: 'jwk' }),
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  console.log('Ключ на ' + command + ' дн.:\n');
  console.log(body + '.' + signature);
} else {
  console.log('Настройка: node keygen.js init\nКлюч:      node keygen.js 30');
}
