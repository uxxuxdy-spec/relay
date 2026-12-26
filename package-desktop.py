from pathlib import Path
import os,platform,sys,stat,subprocess,shutil,plistlib,zipfile,hashlib,urllib.request,tarfile
mac=sys.platform=='darwin'
arch=sys.argv[1]
dist=Path('dist')
dist.mkdir(exist_ok=True)
base=dist/('Relay-1.2.0-'+arch)
base.mkdir(exist_ok=True)
root=base/('Relay.app/Contents/Resources' if mac else 'Relay')
root.mkdir(parents=True,exist_ok=True)
runtime=root/'runtime'
runtime.mkdir(exist_ok=True)
shutil.copytree('app',root/'app',dirs_exist_ok=True)
for f in ['AI.md','README.txt']:shutil.copy(f,base)
url='https://nodejs.org/dist/v24.18.0/'
def fetch(name,sha,dest):
    if not dest.exists():urllib.request.urlretrieve(url+name,dest)
    assert hashlib.sha256(dest.read_bytes()).hexdigest()==sha
if mac:
    arm=arch=='arm64'
    name='node-v24.18.0-darwin-'+arch
    f=dist/(name+'.tar.gz')
    fetch(f.name,'e1a97e14c99c803e96c7339403282ea05a499c32f8d83defe9ef5ec66f979ed1' if arm else 'dfd0dbd3e721503434df7b7205e719f61b3a3a31b2bcf9729b8b91fea240f080',f)
    with tarfile.open(f) as tar:
        for member in ['bin/node','LICENSE']:
            (runtime/Path(member).name).write_bytes(tar.extractfile(name+'/'+member).read())
    (runtime/'node').chmod(0o755)
    shutil.copy('Relay.icns',root)
    exe=root.parent/'MacOS/Relay'
    exe.parent.mkdir()
    plist=dict(CFBundleName='Relay',CFBundleDisplayName='Relay',CFBundleIdentifier='com.uxxuxdyspec.relay',CFBundleExecutable='Relay',CFBundleIconFile='Relay',CFBundlePackageType='APPL',CFBundleVersion='120',CFBundleShortVersionString='1.2.0',LSMinimumSystemVersion='13.0',NSHighResolutionCapable=True)
    (root.parent/'Info.plist').write_bytes(plistlib.dumps(plist))
    subprocess.run(['swiftc','-swift-version','5','-target',('arm64' if arm else 'x86_64')+'-apple-macos13.0','-O','Desktop.swift','-o',exe],check=True)
    subprocess.run(['codesign','--force','--sign','-',base/'Relay.app'],check=True)
    subprocess.run(['codesign','--verify','--deep',base/'Relay.app'],check=True)
    label='Mac-Apple-Silicon' if arm else 'Mac-Intel'
    subprocess.run(['ditto','-c','-k','--keepParent',base,dist/('Relay-'+label+'.zip')],check=True)
else:
    sdk=Path('wv')
    if not sdk.exists():
        urllib.request.urlretrieve('https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg',dist/'wv.zip')
        zipfile.ZipFile(dist/'wv.zip').extractall(sdk)
    for n in ['LICENSE','NOTICE']:shutil.copy(sdk/(n+'.txt'),root/('WebView2-'+n+'.txt'))
    shutil.copy(sdk/'build/native/x64/WebView2Loader.dll',root)
    refs=[]
    for n in ['Core','WinForms']:
        f=Path('Microsoft.Web.WebView2.'+n+'.dll')
        shutil.copy(sdk/'lib/net462'/f,root)
        refs.append('/r:'+str(root/f))
    compiler=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    subprocess.run([compiler,'/nologo','/platform:x64','/target:winexe','/win32icon:Relay.ico','/out:'+str(root/'Relay.exe'),*refs,'Desktop.cs'],check=True)
    fetch('win-x64/node.exe','9a4eb5f1c29c6a2e93852ead46b999e284a6a5ca8bab4d4e241d587d025a52de',dist/'node.exe')
    shutil.copy(dist/'node.exe',runtime)
    if not (dist/'LICENSE').exists():urllib.request.urlretrieve('https://raw.githubusercontent.com/nodejs/node/v24.18.0/LICENSE',dist/'LICENSE')
    shutil.copy(dist/'LICENSE',runtime)
    shutil.make_archive('dist/Relay-Windows-x64','zip',base)

