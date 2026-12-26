using System;
using System.IO;
using System.Windows.Forms;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

class Desktop : Form {
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 Process worker;
 WebView2 web=new WebView2();
 [STAThread] static void Main(){
  SetProcessDPIAware();
  Application.EnableVisualStyles();
  Application.Run(new Desktop());
 }
 Desktop(){
  Text="Relay"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  StartPosition=FormStartPosition.CenterScreen;
  MinimumSize=new Size(780,600);
  Size=new Size(Math.Min(1180,Screen.PrimaryScreen.WorkingArea.Width),Math.Min(940,Screen.PrimaryScreen.WorkingArea.Height));
  web.Dock=DockStyle.Fill;
  Controls.Add(web);
  Shown+=OpenRelay;
  FormClosed+=delegate{if(worker!=null&&!worker.HasExited)worker.StandardInput.Close();};
 }
 async void OpenRelay(object sender,EventArgs e){
  try{
   string dir=AppDomain.CurrentDomain.BaseDirectory;
   var start=new ProcessStartInfo(Path.Combine(dir,"runtime","node.exe"),"--no-warnings app/server.cjs --desktop");
   start.WorkingDirectory=dir;start.UseShellExecute=false;start.CreateNoWindow=true;
   start.RedirectStandardOutput=true;start.RedirectStandardInput=true;
   worker=Process.Start(start);
   string url=await worker.StandardOutput.ReadLineAsync();
   if(url==null||!url.StartsWith("http://127.0.0.1:"))throw new Exception("Relay не запустился. Распакуйте архив целиком.");
   string origin=new Uri(url).GetLeftPart(UriPartial.Authority)+"/";
   var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Relay","WebView2"));
   await web.EnsureCoreWebView2Async(env);
   web.CoreWebView2.Settings.AreDevToolsEnabled=false;
   web.CoreWebView2.Settings.AreDefaultContextMenusEnabled=false;
   web.CoreWebView2.NewWindowRequested+=(s,a)=>a.Handled=true;
   web.CoreWebView2.NavigationStarting+=(s,a)=>a.Cancel=!a.Uri.StartsWith(origin,StringComparison.Ordinal);
   web.CoreWebView2.Navigate(url);
  }catch(Exception ex){if(!IsDisposed){MessageBox.Show(ex.Message,"Relay");Close();}}
 }
}
