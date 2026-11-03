using System;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Windows.Forms;

namespace DetenerServidor
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            bool silent = false;
            if (args != null)
            {
                foreach (string arg in args)
                {
                    if (arg.Equals("/silent", StringComparison.OrdinalIgnoreCase) ||
                        arg.Equals("-s", StringComparison.OrdinalIgnoreCase) ||
                        arg.Equals("/q", StringComparison.OrdinalIgnoreCase))
                    {
                        silent = true;
                    }
                }
            }

            int killedCount = 0;
            string projectDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');

            try
            {
                // 1. Buscar procesos node.exe cuya línea de comandos incluya server.mjs
                try
                {
                    using (ManagementObjectSearcher searcher = new ManagementObjectSearcher("SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name = 'node.exe'"))
                    {
                        foreach (ManagementObject obj in searcher.Get())
                        {
                            object cmdLineObj = obj["CommandLine"];
                            object pidObj = obj["ProcessId"];
                            if (cmdLineObj != null && pidObj != null)
                            {
                                string cmdLine = cmdLineObj.ToString();
                                if (cmdLine.IndexOf("server.mjs", StringComparison.OrdinalIgnoreCase) >= 0)
                                {
                                    int pid = Convert.ToInt32(pidObj);
                                    try
                                    {
                                        Process p = Process.GetProcessById(pid);
                                        p.Kill();
                                        p.WaitForExit(1000);
                                        killedCount++;
                                    }
                                    catch { }
                                }
                            }
                        }
                    }
                }
                catch { }

                // 2. Si no se encontró por WMI o como respaldo, buscar proceso ocupando el puerto 3333
                try
                {
                    ProcessStartInfo netstatPsi = new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/c netstat -ano -p tcp | findstr :3333",
                        UseShellExecute = false,
                        RedirectStandardOutput = true,
                        CreateNoWindow = true
                    };
                    using (Process netstatProc = Process.Start(netstatPsi))
                    {
                        string output = netstatProc.StandardOutput.ReadToEnd();
                        netstatProc.WaitForExit(1000);

                        string[] lines = output.Split(new char[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                        foreach (string line in lines)
                        {
                            if (line.Contains("LISTENING") || line.Contains("ESTABLISHED"))
                            {
                                string[] parts = line.Trim().Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
                                if (parts.Length > 0)
                                {
                                    int pid;
                                    if (int.TryParse(parts[parts.Length - 1], out pid))
                                    {
                                        try
                                        {
                                            Process p = Process.GetProcessById(pid);
                                            p.Kill();
                                            p.WaitForExit(1000);
                                            killedCount++;
                                        }
                                        catch { }
                                    }
                                }
                            }
                        }
                    }
                }
                catch { }

                if (!silent)
                {
                    if (killedCount > 0)
                    {
                        MessageBox.Show(
                            "El servidor local de Garmin Running Lab ha sido detenido correctamente.",
                            "Garmin Running Lab",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Information
                        );
                    }
                    else
                    {
                        MessageBox.Show(
                            "No se encontró ninguna instancia activa del servidor de Garmin Running Lab.",
                            "Garmin Running Lab",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Information
                        );
                    }
                }
            }
            catch (Exception ex)
            {
                if (!silent)
                {
                    MessageBox.Show(
                        "Ocurrió un error al intentar detener el servidor:\n\n" + ex.Message,
                        "Garmin Running Lab — Error",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning
                    );
                }
            }
        }
    }
}
