"""Build a private recovery kit from one committed public revision. No network."""
import argparse
from hashlib import sha256
from pathlib import Path
import json
import re
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN = re.compile(
    r"(^|/)(?:\.git|\.env[^/]*|\.wrangler|node_modules|\.dev\.vars|"
    r"account\.local\.json|Steam-Link\.json|install\.sql|[^/]*\.(?:sqlite[^/]*|key|pem|log|pfx|exe))(/|$)", re.I)
PATTERN = re.compile(r"(?:data|history|series)/[a-z0-9_/-]+\.json(?:\.gz)?$")


def git(*args):
    return subprocess.check_output(["git", "-c", "core.autocrlf=false", "-c", "core.eol=lf", *args], cwd=ROOT)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def ensure(ok, message):
    if not ok:
        raise ValueError(message)


def commands(action, portable):
    preamble = r"""@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH="
set "PATH=%~dp0runtime;%SystemRoot%\System32;%SystemRoot%"
set "INFODIFF_HOME=%LOCALAPPDATA%\Infodiff\Public-v1"
set "INFODIFF_HOST=127.0.0.1"
set "NODE=%~dp0runtime\node.exe"
if not exist "%NODE%" set "NODE=node.exe"
cd /d "%~dp0infodiff" || exit /b 1
"""
    if not portable:
        preamble = preamble.replace(r'set "PATH=%~dp0runtime;%SystemRoot%\System32;%SystemRoot%"', '')
    # Keep an explicit refresh free of ambient cloud/AI credentials.
    clear = ["AI_BASE_URL", "AI_API_KEY", "AI_MODEL", "DEEPSEEK_API_KEY", "LOCAL_AI",
             "LOCAL_AI_PORT", "LOCAL_AI_MODEL", "ZHIHU_COOKIE", "REDDIT_CLIENT_ID",
             "REDDIT_CLIENT_SECRET", "PUBLISH_STEAM_LIBRARY", "STEAM_ID", "STEAM_API_KEY",
             "LIBRARY_UPLOAD", "LIBRARY_CONTENT", "INFODIFF_LIBRARY_UPLOAD", "INFODIFF_LIBRARY_CONTENT",
             "FORCE_NIGHTLY", "INFODIFF_SCHEDULE"]
    preamble += "".join('set "'+name+'="\n' for name in clear)
    preamble += 'set "AI_CALL_LIMIT=0"\n'
    if action == "check":
        code = '"%NODE%" check.mjs\n'
    elif action == "refresh":
        code = ('echo Online refresh of public sources. No account is required.\n'
                '"%NODE%" self-host.mjs refresh\n')
    elif action == "backup":
        code = '"%NODE%" self-host.mjs backup\n'
    else:
        code = ('echo Only this computer. Keep this window open.\n'
                'echo http://127.0.0.1:8794/account.html\n'
                '"%NODE%" account-local.mjs --open' + (' --current' if action == 'current' else '') + '\n')
    code += 'set "RC=%ERRORLEVEL%"\nif not "%RC%"=="0" echo Operation failed. See docs/CONTINUITY.md\npopd\npause\nexit /b %RC%\n'
    return (preamble+code).replace('\n', '\r\n').encode('ascii')


def verify_public(z):
    members = [s for s in z.namelist() if not s.endswith('/')]
    ensure(z.testzip() is None and len(members) == len(set(members)), '归档校验失败')
    for path in members:
        ensure(path.startswith('infodiff/') and '..' not in path.split('/') and not FORBIDDEN.search(path),
               '归档含非公开文件，请先复核')
        ensure((z.getinfo(path).external_attr >> 16) & 0o170000 != 0o120000, '拒绝链接文件')
        if z.getinfo(path).file_size < 2048:
            ensure(not re.search(rb'"format"\s*:\s*"infodiff-steam-link"', z.read(path)), '归档含私人绑定文件')
    site = 'infodiff/site/'
    data = json.loads(z.read(site+'data/meta.json'))
    index = json.loads(z.read(site+'data/offline.json'))
    ensure(json.loads(z.read(site+'data/steam.json')).get('myGames') is None, '请先清除旧快照中的私人游戏库')
    ver = data['release']['shell']
    ensure(index['shell'] == ver and index['release'] == data['release']['data']
           and index['updatedAt'] == data['updatedAt']
           and ('src="./app.js?v='+str(ver)+'"').encode() in z.read(site+'index.html'), '请使用已完成数据发布的提交')
    expected = {s[len(site):] for s in members if s.startswith(site)
                and PATTERN.fullmatch(s[len(site):]) and s != site+'data/offline.json'}
    for record in index['files']:
        path = record['path']
        ensure(path in expected, '清单路径异常')
        expected.remove(path)
        payload = z.read(site+path)
        ensure(len(payload) == record['bytes'] and sha256(payload).hexdigest() == record['sha256'], '快照不匹配')
    ensure(not expected, '公开档案不全')
    return members, ver, data['updatedAt']


def build(out, runtime):
    out = out.resolve()
    ensure(out != ROOT and ROOT not in out.parents, '请输出到仓库之外')
    out.mkdir(parents=True, exist_ok=True)
    commit = git('rev-parse', 'HEAD').decode().strip()
    if runtime:
        runtime = runtime.resolve(strict=True)
        ensure(runtime.name.lower() == 'node.exe' and runtime.is_file()
               and runtime.with_name('LICENSE').is_file(), '需可信的 Windows Node.js 和同目录 LICENSE')
    with tempfile.TemporaryDirectory() as temp:
        zipped = Path(temp)/'source.zip'
        git('archive', '--format=zip', '--prefix=infodiff/', '--output='+str(zipped), commit)
        with ZipFile(zipped) as src:
            members, ver, date = verify_public(src)
            stem = 'infodiff-v'+str(ver)+'-'
            source = out/(stem+'source.zip')
            kit = out/(stem+'独立应急版.zip')
            sums = out/(stem+'SHA256.txt')
            ensure(not any(p.exists() for p in [source, kit, sums]), '输出已存在，请使用新目录')
            readme = f"""每日信息差 · v{ver} 独立应急版
公开快照时间（UTC） {date}
源代码提交 {commit}
{'内含 Windows Node.js 运行环境，许可证在 runtime/LICENSE。' if runtime else '此包不含运行环境，请先安装 Node.js 22.13+。'}

先解压整个目录。主站失效时双击 1-Open.cmd，保持命令窗口打开。浏览器没有自动打开时，
在本机浏览器输入 http://127.0.0.1:8794/account.html 。停止时按 Ctrl+C。
只读公开栏目可回到看板。无需账号，不需要网络、Git、AI 或 Cloudflare 登录。
Windows 以外系统可进入 infodiff 目录，使用本机 Node.js 运行 node account-local.mjs。
本包只有公开快照、代码和说明。请另存个人导出的加密账号文件与独立口令。

找回记录
在有进度的浏览器打开账号中心，选“导出加密账号”。迁移到本机版本时，先点“从文件恢复”。
输入导出时的口令，核对记录后确认。若需同一电脑的不同浏览器共享，再连接本机共享服务。
手机的 127.0.0.1 指手机自身。本机版不向手机开放，不要转发端口。恢复后有新增记录时
再次导出文件，回原站登录，按账号中心的“备份与隐私”合并同号文件，再核对同步。
没有加密账号文件时，本包不能取回原账号。游客进度、照片、AI 密钥与私人计划需另外保管。

其他工具
2-Check.cmd 仅检查随包的程序与公开资料。会在临时目录使用虚构资料自测。
3-Refresh-Online.cmd 仅在需要联网抓取公开来源时使用。耗时较长，不读取个人账号或模型密钥。
4-Open-Updated.cmd 打开本机更新后的资料。请先关闭 1 的窗口。1 始终保留随包原版。
5-Backup-Public.cmd 导出独立运行区的公开资料和历史。不会备份账号或浏览器。
更新工作区在 %LOCALAPPDATA%\\Infodiff\\Public-v1，程序没有添加开机或定时任务。
启动前核对包来源与校验值。请勿在公共设备导入私人账号。请勿直接双击 HTML 当作网站运行。

维护与接管
先读 infodiff/docs/CONTINUITY.md、DEEPSEEK.md、ACCOUNT.md 和 SELF_HOST.md。
第三方文章、图片、网络问答和实时抓取依赖外部网络。Windows 脚本仅绑定本机地址。
"""
            with ZipFile(kit, 'x', ZIP_DEFLATED, compresslevel=6) as dest:
                dest.writestr('先读我.txt', readme.replace('\n', '\r\n').encode('utf-8-sig'))
                for name, action in [('1-Open', 'open'), ('2-Check','check'), ('3-Refresh-Online','refresh'),
                                     ('4-Open-Updated','current'), ('5-Backup-Public','backup')]:
                    dest.writestr(name+'.cmd', commands(action, runtime is not None))
                if runtime:
                    dest.write(runtime, 'runtime/node.exe')
                    dest.write(runtime.with_name('LICENSE'), 'runtime/LICENSE')
                for member in members:
                    dest.writestr(member, src.read(member))
            with ZipFile(kit) as z:
                ensure(z.testzip() is None, '应急包无法通过校验')
            with source.open('xb') as f:
                f.write(zipped.read_bytes())
            checks = [(digest(path), path.name) for path in [kit, source]]
            if runtime:
                checks.append((digest(runtime), 'runtime/node.exe'))
            sums.write_text(''.join(value+'  '+name+'\n' for value, name in checks), encoding='utf-8')
            print(stem+commit[:8], len(members), date, 'OK')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('output', type=Path)
    cli.add_argument('--runtime', type=Path, help='已自行核验签名和许可的 Windows node.exe')
    args = cli.parse_args()
    build(args.output, args.runtime)
