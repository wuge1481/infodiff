// 仅支持当前用户的 systemd。没有 --install 时只打印预览。
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

function quote(text) {
  if (/[\r\n]/.test(text)) throw new Error('请使用不含换行的路径');
  return JSON.stringify(text.replaceAll('%','%%').replaceAll('$',()=>'$$'));
}

const app=fileURLToPath(new URL('../self-host.mjs',import.meta.url));
const unit=`[Unit]
Description=InfoDiff reader

[Service]
Type=simple
ExecStart=${quote(process.execPath)} ${quote(app)} start
Restart=on-failure
RestartSec=60
NoNewPrivileges=true
UMask=0077

[Install]
WantedBy=default.target
`;

if (process.argv[2] === '--install') {
  if (process.platform !== 'linux') throw new Error('仅支持 Linux');
  const folder=join(process.env.XDG_CONFIG_HOME || join(homedir(),'.config'),'systemd','user');
  mkdirSync(folder,{recursive:true});
  writeFileSync(join(folder,'infodiff-reader.service'),unit,{flag:'wx',mode:0o600});
  execFileSync('systemctl',['--user','daemon-reload'],{stdio:'inherit'});
  execFileSync('systemctl',['--user','enable','--now','infodiff-reader.service'],{stdio:'inherit'});
} else console.log(unit);
