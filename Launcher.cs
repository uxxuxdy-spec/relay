using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
class Relay {
 [STAThread] static void Main(){
 try{
 string dir=AppDomain.CurrentDomain.BaseDirectory;
 var start=new ProcessStartInfo(Path.Combine(dir,"runtime","node.exe"),"--no-warnings app/server.cjs");
 start.WorkingDirectory=dir;
 start.UseShellExecute=false;
 start.CreateNoWindow=true;
 Process.Start(start);
 }catch(Exception e){MessageBox.Show(e.Message,"Relay");}
 }
}
