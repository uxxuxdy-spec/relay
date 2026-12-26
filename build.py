from pathlib import Path
import zipfile,shutil
out=Path('../outputs')
shutil.copy('AI.md',out/'Relay-AI.md')
for a in ['Windows-x64','Mac-Apple-Silicon','Mac-Intel']:
    dest=out/('Relay-'+a+'.zip')
    with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        def add(f,name=None,exe=False):
            info=zipfile.ZipInfo('Relay/'+(name or str(f).replace('\\','/')),(2026,12,26,12,0,0))
            info.create_system=3
            info.external_attr=(0o100755 if exe else 0o100644)<<16
            z.writestr(info,Path(f).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=3)
        for f in Path('app').rglob('*'):
            if f.is_file():add(f)
        add('AI.md');add('README.txt')
        node=Path('node-v24.18.0-darwin-'+('arm64' if a.endswith('Silicon') else 'x64'))
        add(node/'LICENSE','runtime/LICENSE')
        if a.startswith('Windows'):
            add('Relay.exe',exe=True)
            add('C:/Program Files/nodejs/node.exe','runtime/node.exe',True)
        else:
            Path('Relay.command').write_bytes(b'#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nnohup ./runtime/node --no-warnings app/server.cjs </dev/null >/dev/null 2>&1 &\n')
            add('Relay.command',exe=True)
            add(node/'bin/node','runtime/node',True)
    with zipfile.ZipFile(dest) as z:
        assert not z.testzip()
        print(dest,dest.stat().st_size,len(z.namelist()),flush=True)
