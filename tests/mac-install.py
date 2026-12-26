"""Launch a fresh copy from a path with spaces, using only the packaged runtime."""
from pathlib import Path
import tempfile,subprocess,sys,platform,os,plistlib
arch=sys.argv[1]
machine='arm64' if arch=='arm64' else 'x86_64'
assert platform.machine()==machine,(platform.machine(),machine)
archive=next(Path('dist').glob('Relay-Mac-*.zip')).resolve()
def run(*args,**kw):
    subprocess.run(args,check=True,timeout=60,**kw)
with tempfile.TemporaryDirectory() as d:
    folder=Path(d)/'Unpacked Relay'
    run('ditto','-x','-k',archive,folder)
    source,=folder.glob('*/Relay.app')
    app=Path(d)/'Applications Test/Relay.app'
    app.parent.mkdir()
    run('ditto',source,app)
    run('codesign','--verify','--strict','--deep','--verbose=2',app)
    root=app/'Contents'
    plist=plistlib.loads((root/'Info.plist').read_bytes())
    main=root/'MacOS'/plist['CFBundleExecutable']
    node=root/'Resources/runtime/node'
    assert (root/'Resources/Relay.icns').stat().st_size>1000
    for exe in (main,node):
        assert os.access(exe,os.X_OK)
        assert machine in subprocess.check_output(['lipo','-archs',exe],text=True).split()
    env=dict(os.environ,PATH='/usr/bin:/bin:/usr/sbin:/sbin')
    run(node,'--test','tests/delivery.test.cjs','tests/compress.test.cjs',env=env)
    result=subprocess.run([main,'--relay-smoke-test'],cwd=d,env=env,text=True,stdout=subprocess.PIPE,timeout=45,check=True)
    print(result.stdout)
    assert 'Relay desktop UI ready' in result.stdout
    print('Archive, copy, architecture, signature, embedded Node, native window and WKWebView OK:',machine)

